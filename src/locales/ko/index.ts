// 한국어 글자 모음(기준). 새 글자는 여기 영역 파일에 먼저 넣고, en/ 같은 이름 파일에도 넣는다(빠지면 타입 검사가 실패)
import { common } from './common'
import { settings } from './settings'

export const ko = { ...common, ...settings }

export type MessageKey = keyof typeof ko
