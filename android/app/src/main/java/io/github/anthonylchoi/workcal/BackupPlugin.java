package io.github.anthonylchoi.workcal;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 백업 파일 저장 (js/backup-view.js). 웹 화면은 파일을 내려받지 못하므로 안드로이드 저장 창에서 고른 곳에 쓴다.
 * 사용자가 고른 파일에만 쓰므로 저장소 권한이 필요 없다. 가져오기는 웹의 파일 고르기로 한다
 */
@CapacitorPlugin(name = "BackupFile")
public class BackupPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String name = call.getString("name");
        if (name == null || call.getString("text") == null) {
            call.reject("name과 text가 필요합니다");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(call, intent, "onPicked");
        } catch (ActivityNotFoundException e) {
            call.reject("저장 창을 열 수 없습니다", e);
        }
    }

    @ActivityCallback
    private void onPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        JSObject data = new JSObject();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            data.put("saved", false);
            call.resolve(data);
            return;
        }
        // wt: 있던 파일을 골라 덮어쓸 때 옛 내용이 뒤에 남지 않게 비우고 쓴다
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException("파일을 열 수 없습니다");
            out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
        } catch (IOException | SecurityException e) {
            call.reject("파일에 쓰지 못했습니다", e);
            return;
        }
        data.put("saved", true);
        call.resolve(data);
    }
}
