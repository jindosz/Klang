// Klang PC 앱 시작점. 지금은 웹 화면을 띄우는 껍데기와 "앱 하나만 실행"만 한다.
// (PC 소리 EQ·출력 장치 전환·트레이는 다음 단계, 설계 문서 참고)
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 이미 켜져 있는데 또 실행하면 새로 켜지 않고 있던 창을 앞으로
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        // 링크(VB-CABLE 받는 곳, 개인정보처리방침)를 기본 브라우저로 열기(src/platform.ts의 openExternal)
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("Klang을 시작하지 못했어요");
}
