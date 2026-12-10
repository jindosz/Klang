// 한국어 글자 모음(기준). 새 글자는 여기 영역 파일에 먼저 넣고, en/ 같은 이름 파일에도 넣는다(빠지면 타입 검사가 실패)
import { account } from './account'
import { common } from './common'
import { compare } from './compare'
import { device } from './device'
import { ear } from './ear'
import { eq } from './eq'
import { pc } from './pc'
import { settings } from './settings'

export const ko = { ...common, ...settings, ...eq, ...pc, ...device, ...compare, ...ear, ...account }

export type MessageKey = keyof typeof ko
