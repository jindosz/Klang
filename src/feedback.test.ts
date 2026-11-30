import { describe, expect, it } from 'vitest'
import { ADMIN_UID, approxDataUrlBytes, cooldownRemainingSec, FEEDBACK_LIMITS, formatFeedbackForAi, isAdminUser, validateFeedback } from './feedback'

describe('validateFeedback', () => {
  it('정상 입력은 null을 돌려준다', () => {
    expect(validateFeedback({ category: 'bug', message: 'EQ 화면이 깨져요' })).toBeNull()
  })

  it('빈 내용은 거절한다', () => {
    expect(validateFeedback({ category: 'idea', message: '   ' })).toBeTruthy()
  })

  it('글자 수 한도를 넘으면 거절한다', () => {
    expect(validateFeedback({ category: 'other', message: 'a'.repeat(FEEDBACK_LIMITS.messageMax + 1) })).toBeTruthy()
    expect(validateFeedback({ category: 'bug', message: 'ok', contact: 'x'.repeat(FEEDBACK_LIMITS.contactMax + 1) })).toBeTruthy()
  })

  it('이미지 형식과 크기 한도를 검사한다', () => {
    expect(validateFeedback({ category: 'bug', message: 'ok', image: 'https://example.com/a.png' })).toBeTruthy()
    expect(
      validateFeedback({
        category: 'bug',
        message: 'ok',
        image: 'data:image/webp;base64,' + 'A'.repeat(FEEDBACK_LIMITS.imageMaxChars),
      }),
    ).toBeTruthy()
    expect(validateFeedback({ category: 'bug', message: 'ok', image: 'data:image/webp;base64,AAAA' })).toBeNull()
  })
})

describe('cooldownRemainingSec', () => {
  it('쿨타임 안이면 남은 초를 올림해서 돌려준다', () => {
    expect(cooldownRemainingSec(10_000, 25_500)).toBe(15)
  })

  it('쿨타임이 지나거나 기록이 없으면 0', () => {
    expect(cooldownRemainingSec(0, 50_000)).toBe(0)
    expect(cooldownRemainingSec(10_000, 10_000 + FEEDBACK_LIMITS.cooldownMs)).toBe(0)
  })
})

describe('approxDataUrlBytes', () => {
  it('base64 길이로 바이트 크기를 어림한다', () => {
    expect(approxDataUrlBytes('data:image/webp;base64,AAAAAAAA')).toBe(6)
  })
})

describe('관리자 판별·AI 복사용 정리', () => {
  it('관리자 UID만 참을 돌려준다', () => {
    expect(isAdminUser(ADMIN_UID)).toBe(true)
    expect(isAdminUser('other-uid')).toBe(false)
    expect(isAdminUser(null)).toBe(false)
  })

  it('AI 복사용 문구를 깔끔하게 만든다', () => {
    const text = formatFeedbackForAi({
      id: '1',
      category: 'bug',
      message: '버튼이 안 눌려요',
      env: 'PC 앱 0.1.16 | 1920x1080 | Windows',
      contact: '홍길동',
      image: 'data:image/webp;base64,AAAA',
      createdAt: 1000,
    })
    expect(text).toContain('[버그] PC 앱 0.1.16 | 1920x1080 | Windows')
    expect(text).toContain('버튼이 안 눌려요')
    expect(text).toContain('연락처: 홍길동')
    expect(text).toContain('(스크린샷 첨부됨)')
  })
})
