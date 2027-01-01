package com.gamingzonetycoon.app;

import com.google.android.ump.*;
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

@CapacitorPlugin(name = "GameAds")
public class GameAds extends Plugin {
    private String UNIT, INTERSTITIAL;
    @Override public void load() {
        UNIT = getContext().getString(R.string.rewarded_unit);
        INTERSTITIAL = getContext().getString(R.string.interstitial_unit);
    }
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


    private boolean consentUpdated;

    @PluginMethod public void privacy(PluginCall call) {
        main.post(() -> {
            if ("disabled".equals(UNIT) || current != null) { call.reject("Privacy options unavailable"); return; }
            ConsentInformation info = UserMessagingPlatform.getConsentInformation(getContext());
            info.requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.showPrivacyOptionsForm(getActivity(), error -> {
                    if (error == null) call.resolve();
                    else call.reject("No privacy form available for this device.");
                }), error -> call.reject("Cannot load privacy options."));
        });
    }

    private void request(PluginCall call, boolean automatic) {
        main.post(() -> {
            if ("disabled".equals(UNIT)) { call.reject("Ads disabled"); return; }
            if (current != null) {
                call.reject("Another ad is in progress.");
                return;
            }
            current = call;
            ConsentInformation info = UserMessagingPlatform.getConsentInformation(getContext());
            if (UNIT.contains("3940256099942544") || (consentUpdated && info.canRequestAds())) {
                start(call, automatic);
                return;
            }
            info.requestConsentInfoUpdate(getActivity(), new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(getActivity(), error -> {
                    if (error != null || !info.canRequestAds()) { fail(call, "Ads unavailable."); return; }
                    consentUpdated = true;
                    start(call, automatic);
                }), error -> fail(call, "Ad privacy check unavailable."));
        });
    }

    private void start(PluginCall call, boolean automatic) {
        if (current != call) return;
        main.postDelayed(timeout, 45000);
            if (initialized) {
                loadAd(call, automatic);
                return;
            }
            MobileAds.initialize(getContext(), status -> main.post(() -> {
                initialized = true;
                if (current == call) loadAd(call, automatic);
            }));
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
                        fail(call, "Interstitial unavailable.");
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
                                fail(call, "Could not show interstitial.");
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
                fail(call, "Ad unavailable (" + error.getCode() + "). Please retry.");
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
