package com.gamingzonetycoon.app;

import android.app.Application;
import com.google.android.gms.games.PlayGamesSdk;

public final class GameApplication extends Application {
    @Override public void onCreate() {
        super.onCreate();
        if (!"0".equals(getString(R.string.pgs_game_id))) {
            PlayGamesSdk.initialize(this);
        }
    }
}
