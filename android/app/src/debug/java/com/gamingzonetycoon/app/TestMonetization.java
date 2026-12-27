package com.gamingzonetycoon.app;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

@CapacitorPlugin(name = "TestMonetization")
public class TestMonetization extends Plugin {
    // Google's Android rewarded demo unit. Never accepts an ID from JavaScript.
    private static final String UNIT = "ca-app-pub-3940256099942544/5224354917";
    private static final String INTERSTITIAL = "ca-app-pub-3940256099942544/1033173712";
    private final Handler main = new Handler(Looper.getMainLooper());
    private PluginCall current;
    private boolean initialized;
    private final Runnable timeout = () -> fail(current, "Ad timed out. Check your connection.");

    @PluginMethod
    public void watch(PluginCall call) {
        request(call, false);
    }

    @PluginMethod
    public void interstitial(PluginCall call) {
        request(call, true);
    }

    private void request(PluginCall call, boolean automatic) {
        main.post(() -> {
            if (current != null) {
                call.reject("Another ad is in progress.");
                return;
            }
            current = call;
            main.postDelayed(timeout, 45000);
            if (initialized) {
                loadAd(call, automatic);
                return;
            }
            MobileAds.initialize(getContext(), status -> main.post(() -> {
                initialized = true;
                if (current == call) loadAd(call, automatic);
            }));
        });
    }

    private void fail(PluginCall call, String reason) {
        if (call == null || current != call) return;
        main.removeCallbacks(timeout);
        current = null;
        call.reject(reason);
    }

    private void loadAd(PluginCall call, boolean automatic) {
        if (automatic) {
            InterstitialAd.load(getContext(), INTERSTITIAL, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override public void onAdFailedToLoad(LoadAdError error) {
                        fail(call, "Test interstitial unavailable.");
                    }

                    @Override public void onAdLoaded(InterstitialAd ad) {
                        if (current != call) return;
                        if (!canShow()) {
                            fail(call, "Return to the game and try again.");
                            return;
                        }
                        main.removeCallbacks(timeout);
                        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                            @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                                fail(call, "Could not show test interstitial.");
                            }

                            @Override public void onAdDismissedFullScreenContent() {
                                if (current != call) return;
                                current = null;
                                call.resolve();
                            }
                        });
                        ad.show(getActivity());
                    }
                });
            return;
        }
        RewardedAd.load(getContext(), UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdFailedToLoad(LoadAdError error) {
                fail(call, "Test ad unavailable (" + error.getCode() + "). Please retry.");
            }

            @Override public void onAdLoaded(RewardedAd ad) {
                if (current != call) return;
                if (!canShow()) {
                    fail(call, "Return to the game and try again.");
                    return;
                }
                main.removeCallbacks(timeout);
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdFailedToShowFullScreenContent(AdError error) {
                        fail(call, "Could not show test ad.");
                    }

                    @Override public void onAdDismissedFullScreenContent() {
                        if (current != call) return;
                        current = null;
                        JSObject result = new JSObject();
                        result.put("earned", earned);
                        call.resolve(result);
                    }
                });
                earned = false;
                ad.show(getActivity(), reward -> {
                    if (current == call) earned = true;
                });
            }
            private boolean earned;
        });
    }

    private boolean canShow() {
        return getActivity() != null && !getActivity().isFinishing() &&
            !getActivity().isDestroyed() && getActivity().hasWindowFocus();
    }

    @Override protected void handleOnDestroy() {
        fail(current, "Ad interrupted.");
    }
}
