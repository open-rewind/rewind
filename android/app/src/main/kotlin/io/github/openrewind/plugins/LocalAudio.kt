// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
package io.github.openrewind.plugins

import android.content.Context
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONObject

internal fun SourceStore.authorizeLibrary(id: String) {
    requireActive(id)
    require(JSONObject(field(id,"manifest")).getJSONObject("permissions").opt("localAudio") == true) { "音源未获准读取本地音乐" }
}

internal class LocalAudio(private val context: Context, private val store: SourceStore, private val owner: String) {
    fun search(input: JSONArray): JSONObject {
        store.authorizeLibrary(owner)
        val query = input.getString(1)
        require(query.length <= 256)
        val after = input.optString(2,"0").toLong()
        val tracks = JSONArray()
        val page = JSONObject().put("tracks",tracks)
        val columns = arrayOf("_id","title","artist","album","duration")
        val filter = "is_music != 0 AND _id > ? AND (instr(lower(title),lower(?)) > 0 OR instr(lower(artist),lower(?)) > 0)"
        val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI.buildUpon().appendQueryParameter("limit","51").build()
        requireNotNull(context.contentResolver.query(uri,columns,filter,arrayOf(after.toString(),query,query),"_id ASC")).use {
            while (it.moveToNext()) {
                if (tracks.length() == 50) {
                    page.put("cursor", tracks.getJSONObject(49).getString("id"))
                    break
                }
                val id = it.getLong(0).toString()
                tracks.put(JSONObject().put("id",id).put("title",it.getString(1)).put("artists",JSONArray().put(it.getString(2).orEmpty()))
                    .put("album",it.getString(3).orEmpty()).put("durationMs",it.getLong(4).coerceAtLeast(0)))
            }
        }
        return page
    }
}
