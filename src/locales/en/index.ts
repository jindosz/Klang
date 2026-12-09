// 영어 글자 모음. 영역 파일마다 한국어 파일과 열쇠가 똑같아야 한다
import type { MessageKey } from '../ko'
import type { Msg } from '../types'
import { common } from './common'
import { settings } from './settings'

export const en: Record<MessageKey, Msg> = { ...common, ...settings }
