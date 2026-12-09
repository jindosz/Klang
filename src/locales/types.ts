// 번역 글자의 모양. 보통은 문자열("{n}개" 같은 자리 표시 가능),
// 영어 복수형처럼 값에 따라 글이 달라지면 함수로 쓴다: ({ n }) => (n === 1 ? '1 model' : `${n} models`)
export type Vars = Record<string, string | number>
export type Msg = string | ((vars: Vars) => string)
