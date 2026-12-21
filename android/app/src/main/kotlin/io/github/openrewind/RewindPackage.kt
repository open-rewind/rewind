package io.github.openrewind

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager
import io.github.openrewind.applemusic.AppleMusicModule
import io.github.openrewind.plugins.PluginPackagesModule
import io.github.openrewind.plugins.PluginPlaybackModule

class RewindPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
        listOf(
            AppleMusicModule(context),
            LyriconModule(context),
            RewindMediaStoreModule(context), PluginPackagesModule(context), PluginPlaybackModule(context),
            RewindCookiesModule(context), RewindCryptoModule(context), RewindDeviceModule(context),
            RewindDialogsModule(context), RewindStorageModule(context), RewindAudioTaggerModule(context),
            RewindSegmentationModule(context), RewindAudioControlsModule(context), RewindArtworkModule(context),
        )

    override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
