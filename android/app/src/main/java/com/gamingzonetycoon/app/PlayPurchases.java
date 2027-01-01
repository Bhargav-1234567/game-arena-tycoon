package com.gamingzonetycoon.app;

import com.android.billingclient.api.*;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "PlayPurchases")
public class PlayPurchases extends Plugin {
    private BillingClient client;
    private PluginCall active;
    private ProductDetails selected;
    private String offer;
    private boolean buying;

    @PluginMethod public void queryOwned(PluginCall call) { connect(call, "restore"); }
    @PluginMethod public void quote(PluginCall call) { connect(call, "quote"); }
    @PluginMethod public void checkout(PluginCall call) { connect(call, "checkout"); }

    private synchronized void connect(PluginCall call, String operation) {
        if (!BuildConfig.TEST_BILLING) { call.reject("Billing disabled"); return; }
        if (active != null) { call.reject("Billing busy"); return; }
        active = call;
        if (client == null) client = BillingClient.newBuilder(getContext())
            .setListener((result, purchases) -> {
                synchronized (PlayPurchases.this) {
                    if (buying && active != null) complete(active, result, purchases);
                }
            })
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
        if (client.isReady()) { run(call, operation); return; }
        client.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult result) {
                if (result.getResponseCode() == BillingClient.BillingResponseCode.OK) run(call, operation);
                else finish(call, null);
            }
            @Override public void onBillingServiceDisconnected() { finish(call, null); }
        });
    }

    private synchronized void run(PluginCall call, String operation) {
        if (active != call) return;
        String id = call.getString("id", "");
        if ("restore".equals(operation)) {
            client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (result, purchases) -> complete(call, result, purchases));
        } else if ("quote".equals(operation)) {
            selected = null;
            QueryProductDetailsParams.Product product = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(id).setProductType(BillingClient.ProductType.INAPP).build();
            client.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(product)).build(),
                (result, details) -> {
                    synchronized (PlayPurchases.this) {
                        if (active != call) return;
                        if (result.getResponseCode() != 0 || details.getProductDetailsList().isEmpty()) { finish(call, null); return; }
                        ProductDetails item = details.getProductDetailsList().get(0);
                        ProductDetails.OneTimePurchaseOfferDetails price = item.getOneTimePurchaseOfferDetails();
                        if (price == null || !id.equals(item.getProductId())) { finish(call, null); return; }
                        selected = item;
                        offer = price.getOfferToken();
                        JSObject response = new JSObject();
                        response.put("price", price.getFormattedPrice());
                        finish(call, response);
                    }
                });
        } else {
            String account = call.getString("account", "");
            if (!account.matches("[a-f0-9]{64}") || selected == null || !id.equals(selected.getProductId())) {
                finish(call, null); return;
            }
            BillingFlowParams.ProductDetailsParams.Builder params = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(selected);
            if (offer != null && !offer.isEmpty()) params.setOfferToken(offer);
            selected = null;
            BillingFlowParams flow = BillingFlowParams.newBuilder().setObfuscatedAccountId(account)
                .setProductDetailsParamsList(Collections.singletonList(params.build())).build();
            buying = true;
            getActivity().runOnUiThread(() -> {
                if (active == call && client.launchBillingFlow(getActivity(), flow).getResponseCode() != 0) finish(call, null);
            });
        }
    }

    private synchronized void complete(PluginCall call, BillingResult status, List<Purchase> purchases) {
        if (status.getResponseCode() != 0 || purchases == null) { finish(call, null); return; }
        JSArray records = new JSArray();
        for (Purchase purchase : purchases) {
            if (purchase.getProducts().size() != 1) continue;
            JSObject row = new JSObject();
            row.put("id", purchase.getProducts().get(0));
            row.put("token", purchase.getPurchaseToken());
            row.put("pending", purchase.getPurchaseState() != Purchase.PurchaseState.PURCHASED);
            records.put(row);
        }
        JSObject response = new JSObject();
        response.put("records", records);
        finish(call, response);
    }

    private synchronized void finish(PluginCall call, JSObject response) {
        if (active != call) return;
        buying = false;
        active = null;
        if (response == null) call.reject("Google Play unavailable or purchase cancelled");
        else call.resolve(response);
    }

    @Override protected synchronized void handleOnDestroy() {
        if (active != null) finish(active, null);
        if (client != null) client.endConnection();
    }
}
