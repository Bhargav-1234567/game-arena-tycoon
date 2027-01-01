package com.gamingzonetycoon.app;

import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.core.content.ContextCompat;
import com.google.android.libraries.identity.googleid.*;
import com.google.android.gms.games.PlayGames;
import com.google.android.gms.games.PlayGamesSdk;
import com.google.android.gms.games.SnapshotsClient;
import com.google.android.gms.games.snapshot.Snapshot;
import com.google.android.gms.games.snapshot.SnapshotMetadataChange;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "GameIdentity")
public class GameIdentity extends Plugin {
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @PluginMethod public void signIn(PluginCall call) {
        String clientId = call.getString("clientId");
        if (clientId == null || clientId.isEmpty()) { call.reject("Google client unavailable"); return; }
        getActivity().runOnUiThread(() -> {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(getContext()).getCredentialAsync(getActivity(), request, null,
                ContextCompat.getMainExecutor(getContext()), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override public void onError(GetCredentialException e) { call.reject("Google sign-in cancelled or unavailable"); }
                    @Override public void onResult(GetCredentialResponse response) {
                        try {
                            GoogleIdTokenCredential credential = GoogleIdTokenCredential.createFrom(response.getCredential().getData());
                            JSObject result = new JSObject();
                            result.put("idToken", credential.getIdToken());
                            call.resolve(result);
                        } catch (Exception e) { call.reject("Invalid Google credential"); }
                    }
                });
        });
    }

    @PluginMethod public void snapshot(PluginCall call) {
        String slot = call.getString("slot", "");
        if (!slot.matches("gz_[a-f0-9]{40}") || "0".equals(getContext().getString(R.string.pgs_game_id))) {
            call.reject("Play Games unavailable"); return;
        }
        getActivity().runOnUiThread(() -> {
            PlayGamesSdk.initialize(getActivity().getApplication());
            PlayGames.getGamesSignInClient(getActivity()).signIn().addOnCompleteListener(auth -> {
                if (!auth.isSuccessful() || !auth.getResult().isAuthenticated()) { call.reject("Sign in to Play Games first"); return; }
                SnapshotsClient client = PlayGames.getSnapshotsClient(getActivity());
                client.open(slot, true, SnapshotsClient.RESOLUTION_POLICY_MANUAL).addOnCompleteListener(worker, opened -> {
                    if (!opened.isSuccessful()) { call.reject("Cannot open Play Games save"); return; }
                    if (opened.getResult().isConflict()) {
                        handleConflict(client, opened.getResult().getConflict(), call);
                        return;
                    }
                    Snapshot snapshot = opened.getResult().getData();
                    if (snapshot == null) { call.reject("Missing snapshot"); return; }
                    try {
                        byte[] bytes = snapshot.getSnapshotContents().readFully();
                        String revision = android.util.Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(bytes), android.util.Base64.NO_WRAP);
                        String update = call.getString("data");
                        if (update == null) {
                            JSObject result = new JSObject();
                            result.put("revision", bytes.length == 0 ? "" : revision);
                            result.put("data", new String(bytes, StandardCharsets.UTF_8));
                            client.discardAndClose(snapshot);
                            call.resolve(result);
                        } else if (!call.getString("expected", "").equals(bytes.length == 0 ? "" : revision)) {
                            client.discardAndClose(snapshot);
                            call.reject("Cloud save changed. Compare again.");
                        } else {
                            if (!snapshot.getSnapshotContents().writeBytes(update.getBytes(StandardCharsets.UTF_8))) throw new java.io.IOException();
                            client.commitAndClose(snapshot, new SnapshotMetadataChange.Builder().setDescription("Gaming Zone Tycoon").build())
                                .addOnCompleteListener(done -> {
                                    if (done.isSuccessful()) call.resolve(); else call.reject("Cloud save failed");
                                });
                        }
                    } catch (Exception e) { client.discardAndClose(snapshot); call.reject("Could not process cloud save"); }
                });
            });
        });
    }

    private void handleConflict(SnapshotsClient client, SnapshotsClient.SnapshotConflict conflict, PluginCall call) {
        Snapshot first = conflict.getSnapshot(), second = conflict.getConflictingSnapshot();
        try {
            String a = new String(first.getSnapshotContents().readFully(), StandardCharsets.UTF_8);
            String b = new String(second.getSnapshotContents().readFully(), StandardCharsets.UTF_8);
            String choice = call.getString("choice");
            if (choice != null && (a.equals(choice) || b.equals(choice)) &&
                    conflict.getConflictId().equals(call.getString("conflictId"))) {
                Snapshot winner = a.equals(choice) ? first : second;
                client.discardAndClose(winner == first ? second : first);
                client.resolveConflict(conflict.getConflictId(), winner).addOnCompleteListener(done -> {
                    if (!done.isSuccessful()) { call.reject("Compare cloud versions again."); return; }
                    if (done.getResult().isConflict()) {
                        client.discardAndClose(done.getResult().getConflict().getSnapshot());
                        client.discardAndClose(done.getResult().getConflict().getConflictingSnapshot());
                        call.reject("Cloud save changed. Compare again.");
                        return;
                    }
                    client.discardAndClose(done.getResult().getData());
                    call.resolve();
                });
                return;
            }
            JSObject result = new JSObject();
            result.put("conflictId", conflict.getConflictId());
            result.put("first", a);
            result.put("second", b);
            call.resolve(result);
        } catch (Exception err) { call.reject("Could not compare cloud versions."); }
        client.discardAndClose(first);
        client.discardAndClose(second);
    }

    @Override protected void handleOnDestroy() { worker.shutdown(); super.handleOnDestroy(); }
}
