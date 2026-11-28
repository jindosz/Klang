package io.github.jindosz.audiogear;

import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 플레이 스토어 판: 업데이트는 스토어가 하므로 받기·설치 기능이 없는 빈 플러그인.
 * MainActivity가 두 판에서 같은 이름으로 등록하려고 둔다(진짜는 src/github의 AppUpdatePlugin.java).
 * 웹 코드도 스토어 판에서는 이 플러그인을 부르지 않는다(src/buildInfo.ts의 STORE_BUILD).
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {}
