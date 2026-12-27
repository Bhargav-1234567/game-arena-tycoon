package com.gamingzonetycoon.app;

import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "InternetStatus")
public class InternetStatus extends Plugin {
    private ConnectivityManager manager;
    private boolean registered;
    private final ConnectivityManager.NetworkCallback callback = new ConnectivityManager.NetworkCallback() {
        @Override public void onAvailable(Network network) { changed(); }
        @Override public void onLost(Network network) { changed(); }
        @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) { changed(); }
    };

    @Override public void load() {
        manager = getContext().getSystemService(ConnectivityManager.class);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                manager.registerDefaultNetworkCallback(callback);
            } else {
                manager.registerNetworkCallback(new NetworkRequest.Builder()
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build(), callback);
            }
            registered = true;
        } catch (RuntimeException error) {
            // Manual retry and periodic status reads still work without callbacks.
            android.util.Log.w("InternetStatus", "Network callback unavailable", error);
        }
    }

    private void changed() {
        // Read the current default route on the plugin thread, including during Wi-Fi/mobile handoffs.
        notifyListeners("change", new JSObject());
    }

    @PluginMethod public void getStatus(PluginCall call) {
        Network active = manager.getActiveNetwork();
        NetworkCapabilities caps = active == null ? null : manager.getNetworkCapabilities(active);
        boolean online = caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        JSObject result = new JSObject();
        result.put("online", online);
        call.resolve(result);
    }

    @Override protected void handleOnDestroy() {
        if (registered) manager.unregisterNetworkCallback(callback);
        super.handleOnDestroy();
    }
}
