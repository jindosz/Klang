// 서버 창구의 Firebase 구현(Auth: 이메일 로그인, Firestore: 데이터).
// 저장 위치: users/{uid}/{묶음}/{id} 문서 = { updatedAt, deleted?, data? }. 보안 규칙(firestore.rules)으로 본인만 읽고 씀.
// 이 파일은 로그인 기능을 쓸 때만 불러온다(syncBackend.ts의 import()) → 첫 화면 크기에 Firebase가 안 들어감
import { getApp, getApps, initializeApp } from 'firebase/app'
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth'
import {
  addDoc,
  collection,
  doc,
  getDocs,
  getFirestore,
  initializeFirestore,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import type { FirebaseConfig } from './firebaseConfig'
import type { SyncDoc } from './sync'
import type { SyncBackend, SyncCollection } from './syncBackend'
import { SYNC_TABLES } from './types'

/** Firestore 묶음 쓰기 한 번에 넣을 수 있는 최대 개수 */
const BATCH_LIMIT = 500

/** 같은 앱에서 동기화·피드백이 Firebase 앱과 Firestore를 중복 초기화하지 않고 함께 쓴다 */
let cachedDb: Firestore | null = null
function getFirebaseApp(config: FirebaseConfig) {
  return getApps().length ? getApp() : initializeApp(config)
}
function getDb(config: FirebaseConfig): Firestore {
  if (cachedDb) return cachedDb
  const app = getFirebaseApp(config)
  try {
    // undefined 값이 든 필드는 빼고 저장(우리 레코드엔 선택 필드가 많음)
    cachedDb = initializeFirestore(app, { ignoreUndefinedProperties: true })
  } catch {
    cachedDb = getFirestore(app)
  }
  return cachedDb
}

export interface FeedbackDocInput {
  category: 'bug' | 'idea' | 'other'
  message: string
  env: string
  contact?: string
  image?: string
}

/** 로그인 없이 피드백 한 건을 feedback 컬렉션에 저장(보안 규칙에서 create만 허용) */
export async function submitFeedbackToFirebase(config: FirebaseConfig, input: FeedbackDocInput): Promise<void> {
  const db = getDb(config)
  await addDoc(collection(db, 'feedback'), {
    category: input.category,
    message: input.message,
    env: input.env,
    ...(input.contact ? { contact: input.contact } : {}),
    ...(input.image ? { image: input.image } : {}),
    createdAt: serverTimestamp(),
  })
}

export function createFirebaseBackend(config: FirebaseConfig): SyncBackend {
  const app = getFirebaseApp(config)
  const auth = getAuth(app)
  auth.languageCode = 'ko' // 비밀번호 재설정 메일을 한국어로
  const db = getDb(config)
  const col = (uid: string, c: SyncCollection) => collection(db, 'users', uid, c)

  return {
    onUser(cb) {
      return onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, email: u.email } : null))
    },
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth, email, password)
    },
    async signUp(email, password) {
      await createUserWithEmailAndPassword(auth, email, password)
    },
    async resetPassword(email) {
      await sendPasswordResetEmail(auth, email)
    },
    async signOut() {
      await signOut(auth)
    },
    async deleteAccount() {
      if (auth.currentUser) await deleteUser(auth.currentUser)
    },
    async pullSince(uid, c, since) {
      const snap = await getDocs(query(col(uid, c), where('syncedAt', '>', Timestamp.fromMillis(since))))
      return snap.docs.map((d) => {
        const v = d.data() as Omit<SyncDoc, 'id' | 'syncedAt'> & { syncedAt?: Timestamp }
        return { ...v, id: d.id, syncedAt: v.syncedAt?.toMillis() ?? 0 }
      })
    },
    async push(uid, c, docs) {
      for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db)
        for (const d of docs.slice(i, i + BATCH_LIMIT)) {
          // syncedAt은 서버가 받은 시각(serverTimestamp)으로 찍는다
          const payload = d.deleted
            ? { updatedAt: d.updatedAt, deleted: true, syncedAt: serverTimestamp() }
            : { updatedAt: d.updatedAt, data: d.data, syncedAt: serverTimestamp() }
          batch.set(doc(col(uid, c), d.id), payload)
        }
        await batch.commit()
      }
    },
    async deleteAllData(uid) {
      for (const c of [...SYNC_TABLES, 'ear'] as SyncCollection[]) {
        const snap = await getDocs(col(uid, c))
        for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
          const batch = writeBatch(db)
          for (const d of snap.docs.slice(i, i + BATCH_LIMIT)) batch.delete(d.ref)
          await batch.commit()
        }
      }
    },
  }
}
