// 배포판에서는 검은 콘솔 창이 같이 뜨지 않게
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    klang_lib::run()
}
