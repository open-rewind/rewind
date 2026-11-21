// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.facebook.react.modules.core.DeviceEventManagerModule
import io.github.openrewind.player.PlayerBridge

class EngineRemovalReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_PACKAGE_FULLY_REMOVED || intent.getBooleanExtra(Intent.EXTRA_REPLACING,false)) return
        val id = intent.data?.schemeSpecificPart ?: return
        val store = SourceStore(context)
        try {
            val origin = store.readableDatabase.rawQuery("SELECT origin FROM sources WHERE id=? AND removing=0",arrayOf(id)).use {
                if (it.moveToFirst()) it.getString(0) else null
            }
            if (origin?.startsWith("android-engine:") != true) return
            store.beginRemoval(id, store.removalPlan(id))
        } finally { store.close() }
        val react = PlayerBridge.context ?: return
        if (react.hasActiveReactInstance()) react.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("rewind.engineRemoved",id)
    }
}
