package io.github.jindosz.audiogear;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONException;

/**
 * 웹 화면(src/eqEngine.ts)과 SystemEqService를 잇는 Capacitor 플러그인.
 * 웹에서 registerPlugin('SystemEq')로 불러 apply / off / status를 부르고,
 * 알림의 "끄기"처럼 앱 밖에서 상태가 바뀌면 "statusChange" 이벤트로 알려 준다.
 */
@CapacitorPlugin(name = "SystemEq")
public class SystemEqPlugin extends Plugin {

    private final SystemEqService.Listener listener = s -> notifyListeners("statusChange", toJs(s));

    @Override
    public void load() {
        SystemEqService.setListener(listener);
    }

    @Override
    protected void handleOnDestroy() {
        // 새 화면이 이미 자기 리스너를 등록했을 수 있어서, 내 것일 때만 지운다
        SystemEqService.clearListener(listener);
    }

    /** EQ 걸기(이미 켜져 있으면 값만 바꿈). 결과 상태는 statusChange 이벤트로 온다 */
    @PluginMethod
    public void apply(PluginCall call) {
        float[] cutoffs;
        float[] gains;
        float[] gainsRight;
        try {
            cutoffs = toFloats(call.getArray("cutoffs"));
            gains = toFloats(call.getArray("gains"));
            // 내 귀 보정이 켜져 있을 때만 온다(없으면 빈 배열 → 양쪽 같음)
            gainsRight = toFloats(call.getArray("gainsRight"));
        } catch (JSONException e) {
            call.reject(getContext().getString(R.string.eq_read_failed, e.getMessage()));
            return;
        }
        if (cutoffs.length == 0 || cutoffs.length != gains.length) {
            call.reject(getContext().getString(R.string.eq_band_mismatch));
            return;
        }
        askNotificationPermissionOnce();
        Intent intent = new Intent(getContext(), SystemEqService.class)
                .setAction(SystemEqService.ACTION_APPLY)
                .putExtra(SystemEqService.EXTRA_NAME, call.getString("name", "EQ"))
                .putExtra(SystemEqService.EXTRA_CUTOFFS, cutoffs)
                .putExtra(SystemEqService.EXTRA_GAINS, gains)
                .putExtra(SystemEqService.EXTRA_GAINS_R, gainsRight.length == gains.length ? gainsRight : null)
                .putExtra(SystemEqService.EXTRA_INPUT_GAIN, call.getFloat("inputGain", 0f))
                .putExtra(SystemEqService.EXTRA_BALANCE, call.getFloat("balanceDb", 0f));
        getContext().startForegroundService(intent);
        call.resolve();
    }

    /** 내 귀 균형만 바꾸기(EQ 값 그대로). 꺼져 있으면 아무것도 안 함 */
    @PluginMethod
    public void setBalance(PluginCall call) {
        if (SystemEqService.getStatus().on) {
            getContext().startForegroundService(new Intent(getContext(), SystemEqService.class)
                    .setAction(SystemEqService.ACTION_BALANCE)
                    .putExtra(SystemEqService.EXTRA_BALANCE, call.getFloat("balanceDb", 0f)));
        }
        call.resolve();
    }

    /** 걸린 효과를 잠깐 끄기/다시 켜기(내 귀 균형 시험 중). 꺼져 있으면 아무것도 안 함 */
    @PluginMethod
    public void setBypass(PluginCall call) {
        if (SystemEqService.getStatus().on) {
            getContext().startForegroundService(new Intent(getContext(), SystemEqService.class)
                    .setAction(SystemEqService.ACTION_BYPASS)
                    .putExtra(SystemEqService.EXTRA_BYPASS, call.getBoolean("on", false)));
        }
        call.resolve();
    }

    /** EQ 끄기 */
    @PluginMethod
    public void off(PluginCall call) {
        if (SystemEqService.getStatus().on) {
            getContext().startForegroundService(
                    new Intent(getContext(), SystemEqService.class).setAction(SystemEqService.ACTION_OFF));
        }
        call.resolve();
    }

    /** 지금 상태 */
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(toJs(SystemEqService.getStatus()));
    }

    private static JSObject toJs(SystemEqService.Status s) {
        JSObject o = new JSObject();
        o.put("on", s.on);
        if (s.name != null) o.put("name", s.name);
        if (s.mode != null) o.put("mode", s.mode);
        if (s.error != null) o.put("error", s.error);
        return o;
    }

    private static float[] toFloats(JSArray array) throws JSONException {
        if (array == null) return new float[0];
        float[] out = new float[array.length()];
        for (int i = 0; i < out.length; i++) out[i] = (float) array.getDouble(i);
        return out;
    }

    /**
     * 안드로이드 13부터 알림을 띄우려면 허락이 필요하다. 거절해도 EQ는 걸린다(알림만 안 보임, EQ 화면 맨 위에서 끌 수 있음).
     * 적용할 때마다 묻지 않게 처음 한 번만 묻는다
     */
    private void askNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < 33 || getActivity() == null) return;
        if (getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return;
        SharedPreferences prefs = getContext().getSharedPreferences(SystemEqService.PREFS, Context.MODE_PRIVATE);
        if (prefs.getBoolean("askedNotification", false)) return;
        prefs.edit().putBoolean("askedNotification", true).apply();
        getActivity().runOnUiThread(() ->
                getActivity().requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 7301));
    }
}
