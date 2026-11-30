// Windows 기본 출력 장치 바꾸기·되돌리기와 볼륨 따라가기(PC에 적용, src/pcEq.ts가 부른다).
// - 켤 때(pc_audio_begin): 지금 기본 출력을 "원래 장치"로 기억(파일에도 저장) → 기본 출력을 CABLE Input으로
//   (콘솔·멀티미디어·통신 세 역할 모두). 원래 장치 이름을 돌려줘서 웹 쪽이 EQ 소리를 거기로 내보낸다.
// - 끌 때·앱을 닫을 때(pc_audio_end): 원래 장치로 되돌린다. 앱이 갑자기 꺼졌으면 다음에 켤 때 파일을 보고 되돌린다.
// - 볼륨 따라가기: 출력이 CABLE이면 키보드 볼륨 키가 CABLE 볼륨을 바꾸는데 VB-CABLE은 그 값을 무시한다
//   → 켜져 있는 동안 0.2초마다 CABLE 볼륨·음소거를 원래 장치에 그대로 반영한다.
// 기본 출력 바꾸기는 Windows가 공개하지 않은 IPolicyConfig를 쓴다(SoundSwitch·EarTrumpet·소리결 등이 쓰는 방법).
use serde::Serialize;

/// 출력 장치 하나
#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct OutputDevice {
    pub id: String,
    pub name: String,
}

#[cfg_attr(not(windows), allow(dead_code))]
/// VB-CABLE의 출력 쪽(Windows 소리를 받는 가짜 스피커) 이름인지
pub fn is_cable(name: &str) -> bool {
    name.to_lowercase().contains("cable input")
}

#[cfg_attr(not(windows), allow(dead_code))]
/// "원래 장치" 고르기: 지금 기본 출력이 CABLE이 아니면 그것, CABLE이면(이미 바뀌어 있음)
/// 전에 저장해 둔 장치(아직 있으면), 그것도 없으면 CABLE이 아닌 첫 장치
pub fn pick_original(devices: &[OutputDevice], current_default: Option<&str>, saved: Option<&str>) -> Option<OutputDevice> {
    let find = |id: &str| devices.iter().find(|d| d.id == id && !is_cable(&d.name)).cloned();
    current_default
        .and_then(find)
        .or_else(|| saved.and_then(find))
        .or_else(|| devices.iter().find(|d| !is_cable(&d.name)).cloned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dev(id: &str, name: &str) -> OutputDevice {
        OutputDevice { id: id.into(), name: name.into() }
    }

    #[test]
    fn 지금_기본_출력이_원래_장치() {
        let list = [dev("c", "CABLE Input (VB-Audio Virtual Cable)"), dev("z", "스피커(ZH3)")];
        assert_eq!(pick_original(&list, Some("z"), None).unwrap().id, "z");
    }

    #[test]
    fn 이미_cable이면_저장해_둔_장치() {
        let list = [dev("c", "CABLE Input (VB-Audio Virtual Cable)"), dev("z", "스피커(ZH3)"), dev("k", "K66")];
        assert_eq!(pick_original(&list, Some("c"), Some("k")).unwrap().id, "k");
    }

    #[test]
    fn 저장해_둔_장치가_없어졌으면_cable이_아닌_첫_장치() {
        let list = [dev("c", "CABLE Input (VB-Audio Virtual Cable)"), dev("z", "스피커(ZH3)")];
        assert_eq!(pick_original(&list, Some("c"), Some("gone")).unwrap().id, "z");
    }

    #[test]
    fn cable밖에_없으면_없음() {
        let list = [dev("c", "CABLE Input (VB-Audio Virtual Cable)")];
        assert!(pick_original(&list, Some("c"), None).is_none());
    }
}

#[cfg(windows)]
pub use imp::*;

// IPolicyConfig 메서드 이름은 Windows 원래 이름(PascalCase) 그대로
#[cfg(windows)]
#[allow(non_snake_case)]
mod imp {
    use super::{is_cable, pick_original, OutputDevice};
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::Duration;
    use tauri::{AppHandle, Manager, State};
    use windows::core::{interface, GUID, HRESULT, IUnknown, IUnknown_Vtbl, PCWSTR};
    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCommunications, eConsole, eMultimedia, eRender, ERole, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
        DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ,
    };

    /// Windows가 공개하지 않은 "기본 장치 정하기" 창구(Windows 7 이후 같은 모양)
    #[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
    unsafe trait IPolicyConfig: IUnknown {
        fn GetMixFormat(&self, id: PCWSTR, format: *mut *mut c_void) -> HRESULT;
        fn GetDeviceFormat(&self, id: PCWSTR, default: i32, format: *mut *mut c_void) -> HRESULT;
        fn ResetDeviceFormat(&self, id: PCWSTR) -> HRESULT;
        fn SetDeviceFormat(&self, id: PCWSTR, endpoint: *mut c_void, mix: *mut c_void) -> HRESULT;
        fn GetProcessingPeriod(&self, id: PCWSTR, default: i32, def: *mut i64, min: *mut i64) -> HRESULT;
        fn SetProcessingPeriod(&self, id: PCWSTR, period: *mut i64) -> HRESULT;
        fn GetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
        fn SetShareMode(&self, id: PCWSTR, mode: *mut c_void) -> HRESULT;
        fn GetPropertyValue(&self, id: PCWSTR, key: *const c_void, value: *mut c_void) -> HRESULT;
        fn SetPropertyValue(&self, id: PCWSTR, key: *const c_void, value: *mut c_void) -> HRESULT;
        fn SetDefaultEndpoint(&self, id: PCWSTR, role: ERole) -> HRESULT;
        fn SetEndpointVisibility(&self, id: PCWSTR, visible: i32) -> HRESULT;
    }
    const CLSID_POLICY_CONFIG: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

    type Res<T> = Result<T, String>;
    fn err(e: windows::core::Error) -> String {
        format!("Windows 오디오 오류: {e}")
    }

    fn com() {
        // 이미 초기화돼 있으면(다른 방식) 실패를 돌려주지만 그대로 써도 된다
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
    }

    fn enumerator() -> Res<IMMDeviceEnumerator> {
        com();
        unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(err) }
    }

    fn device_id(d: &IMMDevice) -> Res<String> {
        unsafe {
            let p = d.GetId().map_err(err)?;
            let s = p.to_string().map_err(|e| e.to_string());
            CoTaskMemFree(Some(p.0 as *const c_void));
            s
        }
    }

    fn device_name(d: &IMMDevice) -> String {
        unsafe {
            d.OpenPropertyStore(STGM_READ)
                .and_then(|store| store.GetValue(&PKEY_Device_FriendlyName))
                .map(|v| v.to_string())
                .unwrap_or_default()
        }
    }

    pub fn list_outputs() -> Res<Vec<OutputDevice>> {
        let en = enumerator()?;
        unsafe {
            let col = en.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE).map_err(err)?;
            let mut out = Vec::new();
            for i in 0..col.GetCount().map_err(err)? {
                let d = col.Item(i).map_err(err)?;
                out.push(OutputDevice { id: device_id(&d)?, name: device_name(&d) });
            }
            Ok(out)
        }
    }

    fn default_output_id() -> Option<String> {
        let en = enumerator().ok()?;
        unsafe { en.GetDefaultAudioEndpoint(eRender, eConsole).ok().and_then(|d| device_id(&d).ok()) }
    }

    fn set_default(id: &str) -> Res<()> {
        com();
        let wide: Vec<u16> = id.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let pc: IPolicyConfig = CoCreateInstance(&CLSID_POLICY_CONFIG, None, CLSCTX_ALL).map_err(err)?;
            for role in [eConsole, eMultimedia, eCommunications] {
                pc.SetDefaultEndpoint(PCWSTR(wide.as_ptr()), role).ok().map_err(err)?;
            }
        }
        Ok(())
    }

    fn volume(id: &str) -> Res<IAudioEndpointVolume> {
        let en = enumerator()?;
        let wide: Vec<u16> = id.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            let d = en.GetDevice(PCWSTR(wide.as_ptr())).map_err(err)?;
            d.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None).map_err(err)
        }
    }

    /// 켜져 있는 동안의 상태(앱 전체에 하나)
    #[derive(Default)]
    pub struct PcAudio {
        session: Mutex<Option<Session>>,
    }
    struct Session {
        original_id: String,
        stop: Arc<AtomicBool>,
    }

    /// 되돌릴 장치를 적어 두는 파일(앱이 갑자기 꺼져도 다음에 켤 때 되돌리려고)
    fn restore_file(app: &AppHandle) -> Option<std::path::PathBuf> {
        let dir = app.path().app_data_dir().ok()?;
        let _ = std::fs::create_dir_all(&dir);
        Some(dir.join("pc-audio-restore.txt"))
    }

    #[derive(serde::Serialize)]
    #[serde(rename_all = "camelCase")]
    pub struct BeginResult {
        original_name: String,
    }

    /// 켜기: 원래 장치를 기억하고 기본 출력을 CABLE Input으로, 볼륨 따라가기 시작
    #[tauri::command]
    pub fn pc_audio_begin(app: AppHandle, state: State<'_, PcAudio>) -> Res<BeginResult> {
        let devices = list_outputs()?;
        let cable = devices.iter().find(|d| is_cable(&d.name)).cloned().ok_or("VB-CABLE(CABLE Input)을 찾지 못했어요")?;
        let file = restore_file(&app);
        let saved = file.as_ref().and_then(|f| std::fs::read_to_string(f).ok());
        let current = default_output_id();
        let original = pick_original(&devices, current.as_deref(), saved.as_deref().map(str::trim))
            .ok_or("되돌릴 실제 출력 장치를 찾지 못했어요")?;
        if let Some(f) = &file {
            let _ = std::fs::write(f, &original.id);
        }
        let mut guard = state.session.lock().map_err(|e| e.to_string())?;
        if let Some(old) = guard.take() {
            old.stop.store(true, Ordering::Relaxed);
        }
        set_default(&cable.id)?;
        let stop = Arc::new(AtomicBool::new(false));
        start_volume_follow(cable.id.clone(), original.id.clone(), stop.clone());
        *guard = Some(Session { original_id: original.id.clone(), stop });
        Ok(BeginResult { original_name: original.name })
    }

    /// 끄기: 원래 장치로 되돌리기(켜져 있지 않아도 저장된 파일이 있으면 되돌림)
    #[tauri::command]
    pub fn pc_audio_end(app: AppHandle, state: State<'_, PcAudio>) -> Res<()> {
        end(&app, &state)
    }

    pub fn end(app: &AppHandle, state: &PcAudio) -> Res<()> {
        let session = state.session.lock().map_err(|e| e.to_string())?.take();
        let file = restore_file(app);
        let original = match session {
            Some(s) => {
                s.stop.store(true, Ordering::Relaxed);
                Some(s.original_id)
            }
            None => file.as_ref().and_then(|f| std::fs::read_to_string(f).ok()).map(|s| s.trim().to_string()),
        };
        if let Some(id) = original.filter(|s| !s.is_empty()) {
            // 되돌릴 장치가 그사이 빠졌으면 CABLE이 아닌 첫 장치로
            let devices = list_outputs().unwrap_or_default();
            let target = pick_original(&devices, Some(&id), None).map(|d| d.id).unwrap_or(id);
            set_default(&target)?;
        }
        if let Some(f) = file {
            let _ = std::fs::remove_file(f);
        }
        Ok(())
    }

    /// 앱을 켤 때: 지난번에 갑자기 꺼져 CABLE에 남아 있으면 되돌린다
    pub fn restore_on_start(app: &AppHandle) {
        let state = app.state::<PcAudio>();
        let _ = end(app, &state);
    }

    /// CABLE 볼륨·음소거 → 원래 장치(0.2초마다, 바뀐 것만). 시작할 때 CABLE을 원래 장치 볼륨으로 맞춘다
    fn start_volume_follow(cable_id: String, original_id: String, stop: Arc<AtomicBool>) {
        std::thread::spawn(move || {
            com();
            let (Ok(cable), Ok(real)) = (volume(&cable_id), volume(&original_id)) else { return };
            unsafe {
                if let Ok(v) = real.GetMasterVolumeLevelScalar() {
                    let _ = cable.SetMasterVolumeLevelScalar(v, std::ptr::null());
                }
                if let Ok(m) = real.GetMute() {
                    let _ = cable.SetMute(m.as_bool(), std::ptr::null());
                }
                let mut last = (-1.0f32, false);
                while !stop.load(Ordering::Relaxed) {
                    let v = cable.GetMasterVolumeLevelScalar().unwrap_or(last.0);
                    let m = cable.GetMute().map(|b| b.as_bool()).unwrap_or(last.1);
                    if (v - last.0).abs() > 0.001 || m != last.1 {
                        let _ = real.SetMasterVolumeLevelScalar(v, std::ptr::null());
                        let _ = real.SetMute(m, std::ptr::null());
                        last = (v, m);
                    }
                    std::thread::sleep(Duration::from_millis(200));
                }
            }
        });
    }
}

// Windows가 아닌 곳(리눅스에서 검사할 때)에서는 명령만 있고 아무것도 못 한다
#[cfg(not(windows))]
mod stub {
    #[derive(Default)]
    pub struct PcAudio;

    #[tauri::command]
    pub fn pc_audio_begin() -> Result<(), String> {
        Err("Windows에서만 돼요".into())
    }

    #[tauri::command]
    pub fn pc_audio_end() -> Result<(), String> {
        Ok(())
    }

    pub fn restore_on_start(_app: &tauri::AppHandle) {}
    pub fn end(_app: &tauri::AppHandle, _state: &PcAudio) -> Result<(), String> {
        Ok(())
    }
}
#[cfg(not(windows))]
pub use stub::*;
