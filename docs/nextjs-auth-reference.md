# Next.js Auth Reference: login, token, refresh, idle modal, session data

ใช้ไฟล์นี้ได้ 2 แบบ
- **เทียบกับโค้ดจริง** เพื่อหาจุดที่เหมือนและต่าง และหาไฟล์หรือโค้ดที่ควรลบ ย้าย หรือเปลี่ยนชื่อ (ดูหัวข้อ 9 และ 10)
- **คู่มือสำหรับคนที่มาดูแลต่อ** อยากแก้อะไรให้เปิดหัวข้อ 6 ก่อน จะรู้ว่าต้องแก้ไฟล์ไหน

หลังแก้ระบบ auth ทุกครั้ง ให้อัปเดตไฟล์นี้ใน PR เดียวกัน ถ้าไฟล์นี้ไม่ตรงกับโค้ด คนที่มาดูต่อจะหลงทาง
ขอบเขต: Next.js App Router, BFF (Route Handler เก็บ token ใน HttpOnly cookie)

> ชื่อไฟล์และโฟลเดอร์ใช้โครง `features/` ตาม `kiritor/skills/next-js-starto/references/structure.md`
> ถ้าโปรเจกต์มีกติกาของตัวเองอยู่แล้วและใช้สม่ำเสมอทั้งโปรเจกต์ ให้ยึดของโปรเจกต์ แล้ว map ตารางในหัวข้อ 3 ให้ตรงกับของจริง

---

## 1. สัญญา Backend

| เส้น | รับ | คืน | สถานะ |
|---|---|---|---|
| `POST /login` | `username`, `password` | `auth` | สมมติฐาน: ยังไม่ยืนยันว่ามีเส้นนี้แยก หรือ `/token` รับ user/pass ตรง ๆ |
| `POST /token` | `auth` | `access_token` (JWT มี `exp`), `refresh_token`, `refresh_token_expires_in` (วินาที) | ยืนยันแล้ว |
| `POST /refresh` | `refresh_token` | token ชุดใหม่ และ refresh token ตัวใหม่ | ยืนยันแล้ว: หมุนใหม่ทุกครั้ง |

ยังต้องถาม BE:
- มีเส้น revoke หรือ logout ฝั่ง BE ไหม
- `auth` อายุสั้นและใช้ได้ครั้งเดียวหรือเปล่า
- claim ใน access token มีอะไรบ้าง (ขอตัวอย่าง payload ที่ใช้ค่าปลอม)
- ถ้าจะใช้ role กันหน้าใน Next ต้องขอ JWKS URL หรือ public key ไว้ verify

---

## 2. Flow

### Login
```
LoginForm → signIn() → POST /api/auth/login
  Route Handler: ตรวจ Origin → validate body → BE /login → BE /token
               → แกะ exp → set cookie → ตอบ { ok: true }
```
browser ไม่เห็นทั้ง `auth` และ token

### Refresh (silent และตอนกด "ต่อเวลา")
```
SessionTimeoutProvider (เฉพาะ leader tab) → refreshSession() → POST /api/auth/refresh
  Route Handler: ตรวจ Origin → อ่าน refresh cookie → BE /refresh → set cookie ใหม่ทุกตัว
```

### Idle
```
react-idle-timer: ไม่ขยับครบ (timeout − promptBeforeIdle) → ขึ้น modal
  ต่อเวลา      → refreshSession() → activate()
  ออกจากระบบ / หมดเวลา → signOut() → /login
```

### Logout
```
signOut() → POST /api/auth/logout → (revoke ถ้า BE มี) → ลบ cookie ทุกตัว → /login
```

### อ่านข้อมูลใน token
```
cookie → getSession() (server-only, cache ต่อ request) → SessionUser
  ├─ Server Component / Route Handler ใช้ตรง ๆ
  └─ (protected)/layout → <SessionProvider user> → useSession() ใน client
```

---

## 3. ไฟล์อ้างอิง

| ไฟล์ | หน้าที่ | ฝั่ง |
|---|---|---|
| `app/(auth)/login/page.tsx` | หน้า login แสดง `LoginForm` | server |
| `app/(protected)/layout.tsx` | เรียก `getSession()` ถ้าไม่มี session ให้ redirect แล้วครอบด้วย `SessionProvider` และ `SessionTimeoutProvider` | server |
| `app/api/auth/login/route.ts` | เรียก BE /login แล้ว /token จากนั้น set cookie | server |
| `app/api/auth/refresh/route.ts` | เรียก BE /refresh แล้ว set cookie ใหม่ | server |
| `app/api/auth/logout/route.ts` | revoke (ถ้ามี) แล้วลบ cookie | server |
| `proxy.ts` (Next 16 ขึ้นไป) / `middleware.ts` (รุ่นก่อน) | ถ้าไม่มี access cookie ให้ redirect ไป `/login` | edge/server |
| `features/auth/constants.ts` | ชื่อ cookie และ path ของหน้า public (ไม่มีความลับ proxy import ได้) | shared |
| `features/auth/schemas.ts` | zod: input ของ login, response จาก BE, claim และ type ที่ derive จาก schema | shared |
| `features/auth/server/backend.ts` | เรียก BE `/login`, `/token`, `/refresh` แล้วคืนค่าเป็น `Result` | server-only |
| `features/auth/server/cookies.ts` | `setSessionCookies` / `clearSessionCookies` ใช้ option ชุดเดียวกัน | server-only |
| `features/auth/server/jwt.ts` | `decodeJwtPayload` (และ `verifyJwt` ถ้าต้องกันสิทธิ์ฝั่ง Next) | server-only |
| `features/auth/server/session.ts` | `getSession()` คืน `SessionUser \| null` | server-only |
| `features/auth/api.ts` | ฝั่ง browser: `signIn`, `refreshSession`, `signOut` เรียกเฉพาะ `/api/auth/*` | client |
| `features/auth/components/LoginForm.tsx` | ฟอร์ม กันกดซ้ำ แสดง error ตาม code | client |
| `features/auth/components/SessionProvider.tsx` | Context พร้อม `useSession()` | client |
| `features/auth/components/SessionTimeoutProvider.tsx` | idle timer, silent refresh, leader tab | client |
| `features/auth/components/SessionTimeoutModal.tsx` | modal นับถอยหลัง ปุ่มต่อเวลาและออกจากระบบ | client |
| `lib/api/server-client.ts` | client ฝั่ง server ที่อ่าน cookie แล้วแนบ Bearer ใช้เรียก API อื่น | server-only |
| `lib/security/origin.ts` | `isSameOrigin(req)` | server |
| `config/env.ts` | `BE_API_URL`, `APP_ORIGIN` | server-only |
| `config/session.ts` | ค่า idle และ refresh จาก `NEXT_PUBLIC_*` พร้อม default | client |

**ไม่ควรมี:**
- route `/api/auth/exchange` หรือ `/api/auth/token` ที่ browser เรียก
- `rewrites` ที่ชี้ไป BE `/login`, `/token`, `/refresh`
- `useLogin.ts` ถ้าโปรเจกต์ไม่ใช้ pattern hook (ให้ฟอร์มเรียก `signIn` ตรง ๆ)
- `app/api/auth/me` ถ้าดึงข้อมูลผู้ใช้จาก Server Component ได้

---

## 4. Cookie

| ชื่อ (ตัวอย่าง) | HttpOnly | path | maxAge | เก็บอะไร |
|---|---|---|---|---|
| `access_token` | ใช่ | `/` | `exp − now` | access token |
| `refresh_token` | ใช่ | `/api/auth` | `refresh_token_expires_in` | refresh token |
| `session_exp` | **ไม่** | `/` | เท่ากับ access | epoch วินาทีของ `exp` ให้ทุก tab อ่านไปตั้ง timer ได้ ไม่มีความลับ |

ทุกตัวตั้ง `secure` ใน production และ `sameSite: 'lax'` ตอนลบต้องใช้ `path` เดิม

---

## 5. Config

| env | default | ความหมาย |
|---|---|---|
| `NEXT_PUBLIC_IDLE_TIMEOUT_MS` | `60000` | ไม่ขยับครบเวลานี้แล้ว logout |
| `NEXT_PUBLIC_IDLE_PROMPT_BEFORE_MS` | `30000` (สมมติฐาน) | ขึ้น modal ก่อนหมดเวลาเท่านี้ |
| `NEXT_PUBLIC_REFRESH_BEFORE_MS` | `30000` | silent refresh ก่อน access หมดอายุเท่านี้ |
| `BE_API_URL` | ไม่มี | URL ของ BE ใช้ฝั่ง server เท่านั้น |
| `APP_ORIGIN` | ไม่มี | origin จริงของแอป ใช้ตรวจ CSRF |

ต้องตรวจตอนเริ่มแอปว่า `PROMPT_BEFORE < IDLE_TIMEOUT` และแยกไฟล์ค่า client ออกจาก `config/env.ts` เพื่อไม่ให้ค่าฝั่ง server หลุดเข้า bundle

```ts
// config/session.ts
const num = (v: string | undefined, d: number) => (v ? Number(v) : d);

export const sessionConfig = {
  idleTimeoutMs: num(process.env.NEXT_PUBLIC_IDLE_TIMEOUT_MS, 60_000),
  promptBeforeMs: num(process.env.NEXT_PUBLIC_IDLE_PROMPT_BEFORE_MS, 30_000),
  refreshBeforeMs: num(process.env.NEXT_PUBLIC_REFRESH_BEFORE_MS, 30_000),
};

if (sessionConfig.promptBeforeMs >= sessionConfig.idleTimeoutMs) {
  throw new Error('NEXT_PUBLIC_IDLE_PROMPT_BEFORE_MS must be less than NEXT_PUBLIC_IDLE_TIMEOUT_MS');
}
```

---

## 6. คู่มือดูแล

### 6.1 อยากแก้อะไร ไปที่ไฟล์ไหน

| อยากทำ | แก้ที่ | ต้องระวัง |
|---|---|---|
| เปลี่ยนเวลา idle หรือเวลาขึ้น modal | env `NEXT_PUBLIC_IDLE_*` (ไม่ต้องแก้โค้ด) | prompt ต้องน้อยกว่า timeout และต้อง build ใหม่ เพราะ `NEXT_PUBLIC_` ถูกฝังตอน build |
| เพิ่มหน้าที่ไม่ต้อง login | `features/auth/constants.ts` → `PUBLIC_PATHS` | หน้านั้นต้องไม่อยู่ใต้ `app/(protected)/` |
| เพิ่มหน้าที่ต้อง login | วางไว้ใต้ `app/(protected)/` | ไม่ต้องแก้ proxy |
| ดึงข้อมูลผู้ใช้เพิ่มจาก token | `schemas.ts` (`AccessClaimsSchema`, `SessionUser`) → `server/session.ts` | เพิ่มเฉพาะ field ที่ UI ใช้ |
| BE เปลี่ยนชื่อ field หรือ URL | `schemas.ts` และ `server/backend.ts` | ไฟล์อื่นไม่ต้องแก้ ถ้าต้องแก้หลายที่ แปลว่าโค้ดรั่วออกนอกชั้นนี้ |
| BE เปลี่ยนอายุ token | ไม่ต้องแก้ | maxAge อ่านจาก `exp` และ `refresh_token_expires_in` อยู่แล้ว |
| เปลี่ยนชื่อ cookie | `constants.ts` | ผู้ใช้ที่ login ค้างไว้จะหลุดหนึ่งครั้ง |
| เพิ่ม revoke ตอน logout | `server/backend.ts` และ `app/api/auth/logout/route.ts` | ตกลงกับ BE ก่อนว่าถ้า revoke ไม่สำเร็จจะทำอย่างไร |
| เปลี่ยนหน้าตา modal | `components/SessionTimeoutModal.tsx` | ห้ามแตะ logic ใน Provider |
| เรียก API อื่นของ BE | `lib/api/server-client.ts` → `serverFetch()` | ห้ามแนบ token เอง และห้าม refresh ในไฟล์นี้ |
| กันหน้าตาม role | `server/jwt.ts` เพิ่ม `verifyJwt` แล้วเช็คใน layout หรือ Route Handler | ต้อง verify ลายเซ็นก่อน และ BE ยังต้องเช็คซ้ำ |

### 6.2 อาการ → สาเหตุที่พบบ่อย

| อาการ | ดูที่ |
|---|---|
| login สำเร็จแต่เด้งกลับ `/login` | cookie ไม่ถูก set: `secure` บน http หรือ `path` ผิด หรือ `matcher` ของ proxy ครอบ `/api` |
| redirect วนที่ `/login` | หน้า `/login` ไปอยู่ใต้ `(protected)` หรือไม่อยู่ใน `PUBLIC_PATHS` |
| เปิดหลาย tab แล้วหลุดเอง | refresh ซ้อนกัน: ตรวจ `leaderElection` และ in-flight guard |
| หลุดทั้งที่ยังใช้งานอยู่ | silent refresh ไม่ทำงาน: ตรวจว่ามี `session_exp` cookie และ `REFRESH_BEFORE_MS` น้อยกว่าอายุ access token |
| route login, refresh หรือ logout ตอบ 403 | `APP_ORIGIN` ไม่ตรงกับ origin ที่ browser เห็น (เจอบ่อยหลัง reverse proxy) |
| ชื่อผู้ใช้ไม่อัปเดตหลัง refresh | ไม่ได้เรียก `router.refresh()` หลัง refresh |
| ได้ 401 จาก API อื่นแม้เพิ่ง login | API นั้นไม่ได้เรียกผ่าน `serverFetch()` |

debug ด้วย log ฝั่ง server เท่านั้น (method, path, status, เวลา) ห้าม log token, `auth`, cookie หรือ body ทั้งก้อน

### 6.3 ทำไมถึงทำแบบนี้ (อ่านก่อนเปลี่ยนแนวทาง)

| ตัดสินใจ | เหตุผล | ถ้าจะเปลี่ยน ต้องคิดเรื่อง |
|---|---|---|
| เก็บ token ใน HttpOnly cookie ที่ Next เป็นคน set | JS ใน browser อ่าน token ไม่ได้ จึงลดผลกระทบจาก XSS | การกัน CSRF |
| เรียก `/login` และ `/token` ใน route เดียว | `auth` ไม่ต้องผ่าน browser จุดที่ต้องป้องกันจึงน้อยกว่า | ถ้าจะมี OTP คั่นกลาง ต้องแยก route และกันไม่ให้ `auth` รั่ว |
| refresh ได้ที่ `/api/auth/refresh` ที่เดียว และทีละครั้ง | BE หมุน refresh token ทุกครั้ง ถ้า refresh ซ้อนกันจะหลุด | in-flight guard และ leader tab |
| refresh cookie ตั้ง `path=/api/auth` | ไม่ส่ง refresh token ไปกับทุก request | ตอนลบ cookie ต้องใช้ path เดิม |
| `session_exp` ไม่เป็น HttpOnly | ให้ทุก tab อ่านเวลาหมดอายุได้ และค่านี้ไม่ใช่ความลับ | ห้ามใส่ข้อมูลอื่นลงไปใน cookie นี้ |
| แกะ token โดยไม่ verify | ใช้แค่แสดงผล BE เป็นคนตัดสินสิทธิ์ | ถ้าจะใช้ตัดสินสิทธิ์ฝั่ง Next ต้อง verify ก่อน |
| proxy เช็คแค่ว่ามี cookie หรือไม่ | เร็วและไม่ต้องเรียก BE | layout และ API ยังต้องเช็คซ้ำเสมอ |

---

## 7. โค้ดอ้างอิง

### `features/auth/constants.ts`
```ts
export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
export const SESSION_EXP_COOKIE = 'session_exp';
export const REFRESH_COOKIE_PATH = '/api/auth';
export const PUBLIC_PATHS = ['/login'];
```

### `features/auth/schemas.ts`
```ts
import { z } from 'zod';

export const LoginInputSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const LoginResponseSchema = z.object({ auth: z.string().min(1) });

export const TokenResponseSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
  refresh_token_expires_in: z.number().int().positive(),
});

export const AccessClaimsSchema = z.object({
  sub: z.string(),
  exp: z.number(),
  name: z.string().optional(),
  roles: z.array(z.string()).optional(),
});

export type SessionUser = { id: string; name: string; roles: string[] };

export type AuthErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CREDENTIALS'
  | 'TOKEN_FAILED'
  | 'REFRESH_FAILED'
  | 'BAD_RESPONSE'
  | 'FORBIDDEN';
```

### `features/auth/server/jwt.ts`
```ts
import 'server-only';

export function decodeJwtPayload(token: string): unknown {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}
```
ใช้สำหรับอ่าน `exp` และข้อมูลที่แสดงผลเท่านั้น ถ้าต้องตัดสินสิทธิ์ฝั่ง Next ให้ใช้ `jwtVerify` ของ `jose`

### `features/auth/server/backend.ts`
```ts
import 'server-only';
import { env } from '@/config/env';
import { decodeJwtPayload } from './jwt';
import {
  AccessClaimsSchema,
  LoginResponseSchema,
  TokenResponseSchema,
  type AuthErrorCode,
  type LoginInput,
} from '../schemas';

export type TokenSet = {
  accessToken: string;
  refreshToken: string;
  accessExp: number;
  refreshMaxAge: number;
};

type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: AuthErrorCode };

const fail = (status: number, error: AuthErrorCode) => ({ ok: false, status, error }) as const;

function post(path: string, body: unknown) {
  return fetch(`${env.BE_API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
}

async function toTokenSet(res: Response): Promise<TokenSet | null> {
  const parsed = TokenResponseSchema.safeParse(await res.json().catch(() => null));
  if (!parsed.success) return null;
  const claims = AccessClaimsSchema.safeParse(decodeJwtPayload(parsed.data.access_token));
  if (!claims.success) return null;
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token,
    accessExp: claims.data.exp,
    refreshMaxAge: parsed.data.refresh_token_expires_in,
  };
}

export async function requestAuthCode(input: LoginInput): Promise<Result<string>> {
  const res = await post('/login', input);
  if (res.status === 401) return fail(401, 'INVALID_CREDENTIALS');
  if (!res.ok) return fail(502, 'BAD_RESPONSE');
  const parsed = LoginResponseSchema.safeParse(await res.json().catch(() => null));
  return parsed.success ? { ok: true, data: parsed.data.auth } : fail(502, 'BAD_RESPONSE');
}

export async function requestToken(auth: string): Promise<Result<TokenSet>> {
  const res = await post('/token', { auth });
  if (!res.ok) return fail(502, 'TOKEN_FAILED');
  const tokens = await toTokenSet(res);
  return tokens ? { ok: true, data: tokens } : fail(502, 'BAD_RESPONSE');
}

export async function requestRefresh(refreshToken: string): Promise<Result<TokenSet>> {
  const res = await post('/refresh', { refresh_token: refreshToken });
  if (!res.ok) return fail(401, 'REFRESH_FAILED');
  const tokens = await toTokenSet(res);
  return tokens ? { ok: true, data: tokens } : fail(502, 'BAD_RESPONSE');
}
```
ชื่อ field ของ body ที่ส่งไป `/login` และ `/refresh` เป็นสมมติฐาน ต้องแก้ให้ตรงกับ spec ของ BE

### `features/auth/server/cookies.ts`
```ts
import 'server-only';
import type { NextResponse } from 'next/server';
import { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_COOKIE_PATH, SESSION_EXP_COOKIE } from '../constants';
import type { TokenSet } from './backend';

const secure = process.env.NODE_ENV === 'production';
const access = { httpOnly: true, secure, sameSite: 'lax', path: '/' } as const;
const refresh = { httpOnly: true, secure, sameSite: 'lax', path: REFRESH_COOKIE_PATH } as const;
const meta = { httpOnly: false, secure, sameSite: 'lax', path: '/' } as const;

export function setSessionCookies(res: NextResponse, t: TokenSet) {
  const accessMaxAge = Math.max(0, t.accessExp - Math.floor(Date.now() / 1000));
  res.cookies.set(ACCESS_COOKIE, t.accessToken, { ...access, maxAge: accessMaxAge });
  res.cookies.set(REFRESH_COOKIE, t.refreshToken, { ...refresh, maxAge: t.refreshMaxAge });
  res.cookies.set(SESSION_EXP_COOKIE, String(t.accessExp), { ...meta, maxAge: accessMaxAge });
}

export function clearSessionCookies(res: NextResponse) {
  res.cookies.set(ACCESS_COOKIE, '', { ...access, maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, '', { ...refresh, maxAge: 0 });
  res.cookies.set(SESSION_EXP_COOKIE, '', { ...meta, maxAge: 0 });
}
```

### `lib/security/origin.ts`
```ts
import type { NextRequest } from 'next/server';
import { env } from '@/config/env';

export function isSameOrigin(req: NextRequest) {
  return req.headers.get('origin') === env.APP_ORIGIN;
}
```

### `app/api/auth/login/route.ts`
```ts
import { NextResponse, type NextRequest } from 'next/server';
import { LoginInputSchema } from '@/features/auth/schemas';
import { requestAuthCode, requestToken } from '@/features/auth/server/backend';
import { setSessionCookies } from '@/features/auth/server/cookies';
import { isSameOrigin } from '@/lib/security/origin';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const input = LoginInputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400 });

  const code = await requestAuthCode(input.data);
  if (!code.ok) return NextResponse.json({ error: code.error }, { status: code.status });

  const tokens = await requestToken(code.data);
  if (!tokens.ok) return NextResponse.json({ error: tokens.error }, { status: tokens.status });

  const res = NextResponse.json({ ok: true });
  setSessionCookies(res, tokens.data);
  return res;
}
```

### `app/api/auth/refresh/route.ts`
```ts
import { NextResponse, type NextRequest } from 'next/server';
import { REFRESH_COOKIE } from '@/features/auth/constants';
import { requestRefresh } from '@/features/auth/server/backend';
import { clearSessionCookies, setSessionCookies } from '@/features/auth/server/cookies';
import { isSameOrigin } from '@/lib/security/origin';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });

  const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
  const result = refreshToken ? await requestRefresh(refreshToken) : null;

  if (!result?.ok) {
    const res = NextResponse.json({ error: 'REFRESH_FAILED' }, { status: 401 });
    clearSessionCookies(res);
    return res;
  }

  const res = NextResponse.json({ ok: true });
  setSessionCookies(res, result.data);
  return res;
}
```

### `app/api/auth/logout/route.ts`
```ts
import { NextResponse, type NextRequest } from 'next/server';
import { clearSessionCookies } from '@/features/auth/server/cookies';
import { isSameOrigin } from '@/lib/security/origin';

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res);
  return res;
}
```
ถ้า BE มีเส้น revoke ให้เรียกก่อนลบ cookie ส่วนกรณีที่ revoke ไม่สำเร็จจะทำอย่างไร ต้องตกลงกับ BE

### `features/auth/server/session.ts`
```ts
import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { ACCESS_COOKIE } from '../constants';
import { AccessClaimsSchema, type SessionUser } from '../schemas';
import { decodeJwtPayload } from './jwt';

export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  const claims = AccessClaimsSchema.safeParse(decodeJwtPayload(token));
  if (!claims.success || claims.data.exp * 1000 <= Date.now()) return null;
  return { id: claims.data.sub, name: claims.data.name ?? '', roles: claims.data.roles ?? [] };
});
```
คืนเฉพาะ field ที่ UI ใช้ และ map ชื่อ claim เป็นชื่อของแอปที่ไฟล์นี้ไฟล์เดียว

### `lib/api/server-client.ts`
```ts
import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { env } from '@/config/env';
import { ACCESS_COOKIE } from '@/features/auth/constants';

export async function serverFetch(path: string, init: RequestInit = {}) {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const res = await fetch(`${env.BE_API_URL}${path}`, {
    ...init,
    headers: { ...init.headers, ...(token && { Authorization: `Bearer ${token}` }) },
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/login');
  return res;
}
```
ไฟล์นี้ห้าม refresh เอง เพราะ Server Component เขียน cookie ไม่ได้ ถ้า refresh ตรงนี้ refresh token ตัวเก่าจะถูกหมุนทิ้งไปแล้ว แต่ตัวใหม่บันทึกลง cookie ไม่ได้ ผลคือหลุดทั้งคู่

### `proxy.ts`
```ts
import { NextResponse, type NextRequest } from 'next/server';
import { ACCESS_COOKIE, PUBLIC_PATHS } from '@/features/auth/constants';

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isPublic || req.cookies.has(ACCESS_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL('/login', req.url));
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
```
ถ้าเป็นรุ่นก่อน Next 16 ให้ใช้ไฟล์ `middleware.ts` และตั้งชื่อฟังก์ชันว่า `middleware` ส่วนหน้า `/login` ห้าม redirect ออกเองเพียงเพราะเจอ cookie เพราะ cookie อาจหมดอายุแล้ว และจะทำให้ redirect วน

### `features/auth/api.ts`
```ts
import type { AuthErrorCode, LoginInput } from './schemas';

type ApiResult = { ok: true } | { ok: false; error: AuthErrorCode };

async function post(path: string, body?: unknown): Promise<ApiResult> {
  const res = await fetch(path, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.ok) return { ok: true };
  const data = await res.json().catch(() => ({}));
  return { ok: false, error: data.error ?? 'BAD_RESPONSE' };
}

export const signIn = (input: LoginInput) => post('/api/auth/login', input);
export const signOut = () => post('/api/auth/logout');

let inflight: Promise<ApiResult> | null = null;
export function refreshSession() {
  inflight ??= post('/api/auth/refresh').finally(() => {
    inflight = null;
  });
  return inflight;
}
```

### `features/auth/components/SessionProvider.tsx`
```tsx
'use client';
import { createContext, useContext } from 'react';
import type { SessionUser } from '../schemas';

const SessionContext = createContext<SessionUser | null>(null);

export function SessionProvider({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return <SessionContext.Provider value={user}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const user = useContext(SessionContext);
  if (!user) throw new Error('useSession must be used inside SessionProvider');
  return user;
}
```
`SessionUser` อยู่ใน `schemas.ts` เพื่อให้ client import ได้โดยไม่แตะไฟล์ใน `server/`

### `features/auth/components/SessionTimeoutProvider.tsx`
```tsx
'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useIdleTimer } from 'react-idle-timer';
import { sessionConfig } from '@/config/session';
import { refreshSession, signOut } from '../api';
import { SESSION_EXP_COOKIE } from '../constants';
import { SessionTimeoutModal } from './SessionTimeoutModal';

function readAccessExpMs() {
  const raw = document.cookie.split('; ').find((c) => c.startsWith(`${SESSION_EXP_COOKIE}=`));
  return raw ? Number(raw.split('=')[1]) * 1000 : 0;
}

export function SessionTimeoutProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const logout = useCallback(async () => {
    await signOut();
    router.replace('/login');
  }, [router]);

  const { activate, isLeader, isPrompted, getRemainingTime } = useIdleTimer({
    timeout: sessionConfig.idleTimeoutMs,
    promptBeforeIdle: sessionConfig.promptBeforeMs,
    onPrompt: () => setOpen(true),
    onIdle: logout,
    onActive: () => setOpen(false),
    crossTab: true,
    leaderElection: true,
    syncTimers: 200,
  });

  useEffect(() => {
    const delay = readAccessExpMs() - Date.now() - sessionConfig.refreshBeforeMs;
    const id = setTimeout(async () => {
      if (!isLeader() || isPrompted()) return;
      const res = await refreshSession();
      if (!res.ok) await logout();
      else router.refresh();
    }, Math.max(0, delay));
    return () => clearTimeout(id);
  });

  const handleContinue = async () => {
    const res = await refreshSession();
    if (!res.ok) return logout();
    activate();
    setOpen(false);
    router.refresh();
  };

  return (
    <>
      {children}
      <SessionTimeoutModal
        open={open}
        getRemainingTime={getRemainingTime}
        onContinue={handleContinue}
        onLogout={logout}
      />
    </>
  );
}
```
- effect นี้ไม่มี dependency array โดยตั้งใจ จะได้ตั้ง timer ใหม่ทุกครั้งที่ render หลัง `router.refresh()` จึงอ่าน `session_exp` ค่าใหม่เสมอ
- ให้ refresh เฉพาะ leader tab ส่วน tab อื่นได้ cookie ใหม่ไปเองเพราะใช้ cookie ร่วมกัน
- `router.refresh()` ทำให้ layout เรียก `getSession()` ใหม่ ข้อมูลผู้ใช้จึงอัปเดตตาม claim ใหม่

### `app/(protected)/layout.tsx`
```tsx
import { redirect } from 'next/navigation';
import { getSession } from '@/features/auth/server/session';
import { SessionProvider } from '@/features/auth/components/SessionProvider';
import { SessionTimeoutProvider } from '@/features/auth/components/SessionTimeoutProvider';

export default async function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect('/login');
  return (
    <SessionProvider user={user}>
      <SessionTimeoutProvider>{children}</SessionTimeoutProvider>
    </SessionProvider>
  );
}
```

---

## 8. กติกาที่ต้องผ่าน

1. token และ `auth` ห้ามไปถึง JS ของ browser ห้ามอยู่ใน localStorage, ใน cookie ที่ไม่เป็น HttpOnly, ใน URL หรือใน response JSON
2. โค้ดที่แตะ token ต้องมี `import 'server-only'` ห้ามเก็บ token ในตัวแปรระดับ module
3. Route Handler ที่เปลี่ยนสถานะต้องตรวจ Origin และ validate ด้วย zod
4. response จาก BE ต้องตรวจรูปแบบก่อนใช้ และห้ามส่งต่อให้ browser ทั้งก้อน
5. refresh เกิดได้ที่ `/api/auth/refresh` ที่เดียว ทีละครั้ง (in-flight promise ภายใน tab และ leader ข้ามหลาย tab)
6. `proxy.ts` เป็นแค่ด่านแรก จุดที่ดึงข้อมูลต้องตรวจ session อีกครั้ง การมี cookie ไม่ได้แปลว่า token ใช้ได้
7. ถ้าแกะ token โดยไม่ verify ใช้ได้แค่แสดงผล ถ้าจะใช้กันสิทธิ์ฝั่ง Next ต้อง verify ก่อน และ BE ต้องตรวจทุก request
8. ห้าม log รหัสผ่าน, `auth`, token, header `Authorization` หรือ `Cookie`, body ทั้งก้อน หรือ error object ทั้งก้อน
9. env ที่เป็นความลับห้ามขึ้นต้นด้วย `NEXT_PUBLIC_`
10. 401 จาก login, token หรือ refresh ต้องไม่ถูก interceptor ตีความว่า session หมดอายุแล้วพา redirect วน

---

## 9. Checklist เทียบกับโค้ดปัจจุบัน

ทำทีละหัวข้อ แต่ละข้อให้บันทึกว่า **เหมือน / ต่าง / ไม่มี / มีเกิน** แล้วใส่ path จริงไว้ด้วย

### 8.1 Flow และความปลอดภัย
- [ ] login เรียก BE ทั้งสองเส้นใน Route Handler เดียว
- [ ] browser ไม่เห็น `auth` หรือ token เลย (ตรวจใน Network tab และ response body)
- [ ] cookie เป็น HttpOnly, secure, sameSite และ path ตรงตามหัวข้อ 4
- [ ] ตาราง "อยากแก้อะไร ไปที่ไฟล์ไหน" (หัวข้อ 6.1) ใช้กับโค้ดจริงได้: ถ้าเรื่องเดียวต้องแก้หลายไฟล์ ให้จดเป็นจุดที่ต้องปรับ
- [ ] refresh cookie ตั้ง path ไว้แคบ และตอนลบใช้ path เดิม
- [ ] refresh มี in-flight guard และ leader tab
- [ ] ไม่มีที่ไหน refresh ใน Server Component หรือ server-client
- [ ] ตั้ง maxAge จาก `exp` และ `refresh_token_expires_in` ไม่ใช่ค่าตายตัว
- [ ] มีการตรวจ Origin และ validate ใน route login, refresh, logout
- [ ] idle timeout และ prompt อ่านจาก config และมี default
- [ ] การกดต่อเวลาแล้ว refresh ไม่สำเร็จจะ logout
- [ ] ข้อมูลผู้ใช้มาจาก `getSession()` ไม่ใช่ client แกะ token เอง
- [ ] ไม่มี token หรือรหัสผ่านใน log

### 8.2 ไฟล์ที่ไม่จำเป็น (ลบ)
- [ ] HTTP client หรือ auth service ที่ทำหน้าที่ซ้ำกัน (เก็บไว้แค่ตัวเดียว)
- [ ] route หรือ `rewrites` ที่ทำให้ browser เรียก BE `/login`, `/token`, `/refresh` ได้ตรง
- [ ] util, hook หรือ type ที่ไม่มีใคร import (ตรวจด้วย `npx knip` หรือ `npx ts-prune`)
- [ ] `index.ts` ที่ re-export แต่ไม่มีใครใช้ผ่านไฟล์นี้
- [ ] wrapper ที่ส่งต่ออย่างเดียวโดยไม่เพิ่มอะไร
- [ ] mock, ตัวอย่าง หรือไฟล์ทดลองที่หลุดเข้า `src/`
- [ ] ไฟล์ที่เก็บ token ไว้ใน localStorage, sessionStorage หรือ state ฝั่ง client

### 8.3 ชื่อไม่ตรงกับหน้าที่ (เปลี่ยนชื่อ)
- [ ] ชื่อไฟล์ตรงกับ export หลัก (`LoginForm.tsx` export `LoginForm`)
- [ ] ชื่อฟังก์ชันบอกว่าทำอะไร (`requestToken` ไม่ใช่ `callApi2`, `getSession` ไม่ใช่ `getData`)
- [ ] ไฟล์ชื่อ `utils.ts`, `helper.ts`, `common.ts` ที่รวมหลายเรื่องไว้ด้วยกัน ให้แยกตามหน้าที่
- [ ] boolean ขึ้นต้นด้วย `is`, `has`, `can` ส่วน handler ขึ้นต้นด้วย `handleXxx` และ prop event ขึ้นต้นด้วย `onXxx`
- [ ] ชื่อเรียกเรื่องเดียวกันใช้คำเดียวกันทั้งโปรเจกต์ (เช่นใช้ `session` อย่างเดียว ไม่สลับกับ `auth` หรือ `user`)
- [ ] ใช้ `proxy.ts` บน Next 16 ขึ้นไป ถ้าเป็น `middleware.ts` ให้จดไว้ อย่าเปลี่ยนชื่อเองถ้าไม่ได้ขอ

### 8.4 อยู่ผิดที่ (ย้าย)
- [ ] โค้ดที่แตะ token อยู่ใน `features/auth/server/` หรือ `lib/api/server-*` และมี `server-only`
- [ ] component ที่ใช้แค่ route เดียวอยู่ใน `app/<route>/_components/`
- [ ] component ที่ใช้ร่วม 2 feature ขึ้นไปอยู่ใน `components/`
- [ ] อ่าน env ผ่าน `config/env.ts` (server) และ `config/session.ts` (client) เท่านั้น ไม่เรียก `process.env` กระจายทั่วโปรเจกต์
- [ ] ค่าคงที่ (ชื่อ cookie, path, error code) อยู่ใน `constants.ts` หรือ `schemas.ts` ไม่ hardcode ซ้ำหลายที่
- [ ] ทิศทาง import ถูกต้อง: client ไม่ import `server/` และ feature ไม่ import ไส้ในของ feature อื่น

### 8.5 อ่านยาก
- [ ] component ยาวเกินราว 150 บรรทัด หรือ function ทำหลายเรื่อง ให้แยก
- [ ] ซ้อน if ลึก ให้เปลี่ยนเป็น early return
- [ ] มี magic string หรือ magic number
- [ ] มี `any` หรือ non-null `!` ที่ไม่มีเหตุผล
- [ ] catch ว่าง หรือ catch แล้วกลืน error

### 8.6 code และ comment ที่ไม่จำเป็น (ลบ)
- [ ] comment ที่พูดซ้ำสิ่งที่โค้ดบอกอยู่แล้ว (`// set cookie` เหนือ `setCookie()`)
- [ ] code ที่ถูก comment ทิ้งไว้ (git มีประวัติอยู่แล้ว)
- [ ] JSDoc ที่บอกซ้ำกับ type
- [ ] TODO หรือ FIXME ที่ไม่มีเจ้าของหรือ ticket (ทำเลย หรือเปิด ticket แล้วลบออก)
- [ ] `console.log` ที่ใช้ debug
- [ ] import, ตัวแปร หรือ parameter ที่ไม่ได้ใช้
- [ ] `async`/`await` ที่ไม่จำเป็น หรือ `try/catch` ที่แค่ throw ต่อ
- [ ] type หรือ interface ที่ซ้ำกับที่ derive จาก zod ได้

comment ที่ควรเก็บไว้คือ comment ที่อธิบาย **ทำไม** เช่น ทำไมห้าม refresh ใน server-client หรือทำไม effect ไม่มี dependency array

---

## 10. แบบรายงานผลเทียบ

```md
# Auth review: <project>

## สรุป
- ตรงกับ reference: X ข้อ / ต่าง: Y ข้อ / ไม่มี: Z ข้อ
- ความเสี่ยงสูงสุด: ...

## เหมือน
| หัวข้อ | path จริง |

## ต่าง
| หัวข้อ | ของจริง | reference | ความเสี่ยง (สูง/กลาง/ต่ำ) | แก้อย่างไร |

## ลบ
| path | เหตุผล | ตรวจแล้วว่าไม่มีใคร import |

## เปลี่ยนชื่อ / ย้าย
| จาก | ไป | เหตุผล |

## code/comment ที่ลบ
| path:line | ประเภท |

## คำถามถึง BE
- ...

## ยังไม่ได้ทดสอบ
- ...
```

ลำดับการแก้: ความปลอดภัยก่อน แล้วค่อยลบไฟล์ที่ไม่ใช้ ตามด้วยย้ายและเปลี่ยนชื่อ แล้วจบด้วยลบ code และ comment แต่ละขั้นให้แยก commit และรัน type check, lint และ test ทุกขั้น
