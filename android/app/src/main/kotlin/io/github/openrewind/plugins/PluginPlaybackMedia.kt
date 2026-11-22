// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.net.Uri
import android.os.Bundle
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import org.json.JSONArray
import org.json.JSONObject

internal const val PLAYBACK_RESOURCE_EXTRA = "openrewind.resource"

/** 资源原样交给目标服务；只有实际 URI 才经过会话读权映射。 */
internal fun playbackMediaItem(data: JSONObject, location: (String) -> Uri): MediaItem {
    val resource = if (data.has("resource")) data.getJSONObject("resource").also {
        require(it.get("kind") is String && it.getString("kind").isNotBlank()) { "资源类型无效" }
        require(it.has("payload")) { "缺少资源内容" }
    } else null
    require(data.has("uri") || resource != null) { "播放资源需要 uri 或 resource" }
    val uri = if (data.has("uri")) {
        require(data.get("uri") is String && data.getString("uri").isNotBlank()) { "播放资源地址无效" }
        location(data.getString("uri"))
    } else null
    val artists = data.getJSONArray("artists")
    val metadata = MediaMetadata.Builder().setTitle(data.getString("title"))
        .setArtist((0 until artists.length()).joinToString(" / ") { artists.getString(it) })
    if (data.has("album")) metadata.setAlbumTitle(data.getString("album"))
    if (data.has("artwork")) metadata.setArtworkUri(location(data.getString("artwork")))
    val request = MediaItem.RequestMetadata.Builder()
    if (uri != null) request.setMediaUri(uri)
    if (resource != null) request.setExtras(Bundle().apply { putString(PLAYBACK_RESOURCE_EXTRA, resource.toString()) })
    val trackKey = JSONArray().put(data.getString("sourceId")).put(data.getString("trackId")).toString()
    val item = MediaItem.Builder().setMediaId(trackKey).setMediaMetadata(metadata.build())
        .setRequestMetadata(request.build())
    if (uri != null) item.setUri(uri)
    return item.build()
}
