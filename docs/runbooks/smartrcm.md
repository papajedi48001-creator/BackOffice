# เมนู SmartRCM (เข้า SmartRCM On Web จาก BackOffice)

SmartRCM On Web รันเป็น container แยก (`smartrcm-web`) บนเครื่องเดียวกับ BackOffice และเปิดที่ `https://office-waritch-hosp.moph.go.th/smartrcm/` ผ่าน nginx ตัวเดียวกัน เมนู **SmartRCM** ใน BackOffice เปิดผ่าน `GET /api/smartrcm/launch`

## พฤติกรรม

| สถานะใน BackOffice | กดเมนู SmartRCM แล้ว |
|---|---|
| เข้าสู่ระบบด้วย **Provider ID** หรือ **ThaID** | เข้า SmartRCM ได้ทันทีด้วยบัญชี HOSxP ที่ `opduser.cid` (หรือ `officer.officer_cid`) ตรงกับเลขบัตรของบุคลากร ถ้ามีหลายบัญชีจะให้เลือก |
| เข้าสู่ระบบด้วยชื่อผู้ใช้/รหัสผ่าน หรือ session ที่เปิดก่อนมีคอลัมน์ `sign_in_method` | ไม่ออก ticket ส่งไป `/smartrcm/` ซึ่งบน .251 ตอบ 404 (ดูด้านล่าง) |
| ไม่มีบัญชี HOSxP ที่ใช้งานอยู่และ CID ตรงกัน | SmartRCM แจ้งว่าไม่พบบัญชี ให้ผู้ดูแล HOSxP ใส่ `opduser.cid` |

สิทธิ์การใช้งานใน SmartRCM ยังตัดสินจากบัญชี HOSxP เหมือนเดิม BackOffice แค่ยืนยันตัวตนให้

บน .251 SmartRCM รันด้วย `SMARTRCM_SSO_ONLY=1`: ถ้ายังไม่มี session ของ SmartRCM ทุก URL ใต้ `/smartrcm` (รวมหน้า login และ `/smartrcm/sso` ที่ไม่มี cookie) ตอบ 404 ทางเข้าเดียวคือเมนูใน BackOffice

## การส่งต่อ (ticket)

- BackOffice ถอดรหัสเลขบัตรของบุคลากรบน server แล้วสร้าง ticket อายุ 60 วินาที `v1.<payload>.<sig>` ใส่ใน cookie `smartrcm_sso` (HttpOnly, SameSite=Lax, Secure, `Path=/smartrcm`) แล้ว redirect ไป `/smartrcm/sso` ไม่มี token หรือเลขบัตรใน URL
- payload มี `sub = HMAC(kCid, เลขบัตร)` ไม่ใช่เลขบัตรจริง, ชื่อที่แสดง, `iat`, `exp`, `jti` (ใช้ได้ครั้งเดียว)
- `kSig = HMAC(secret, "smartrcm-sso/sig")`, `kCid = HMAC(secret, "smartrcm-sso/cid")`, ลายเซ็น `HMAC-SHA256(kSig, "v1." + payload)`
- ทั้งสองฝั่งใช้ secret เดียวกัน (อย่างน้อย 32 ตัวอักษร) ฝั่ง BackOffice อยู่ใน `/etc/backoffice/secrets/smartrcm_sso_secret` (ส่งเข้า container ทาง `docker-compose.provider-sso.yml`) ฝั่ง SmartRCM อยู่ใน `/opt/smartrcm/secrets/smartrcm_sso_secret`
- ทุกครั้งที่ส่งต่อ BackOffice บันทึก audit `smartrcm.sso.launch` (metadata `method`) ฝั่ง SmartRCM บันทึกใน log ของตัวเอง
- คำขอ prefetch/RSC ของ Next.js `<Link>` ได้คำตอบเปล่า ไม่ออก ticket และไม่บันทึก audit เมนูจึงโหลดหน้าเต็มแทน
- คำขอที่มาจากเว็บอื่น (`Sec-Fetch-Site: cross-site` / `same-site`) ถูกปฏิเสธ 403

## ติดตั้งบน .251

1. รันชุดติดตั้งของ SmartRCM (`setup-smartrcm-251.sh`) ก่อน สคริปต์สร้าง secret ทั้งสองไฟล์ด้วยค่าเดียวกัน
2. จากนั้นค่อย merge/deploy BackOffice เวอร์ชันนี้ ถ้า deploy ก่อนมีไฟล์ `/etc/backoffice/secrets/smartrcm_sso_secret` คำสั่ง compose จะหยุดเพราะหาไฟล์ secret ไม่เจอ
3. เมนูแสดงเมื่อ web อ่าน secret ได้ ปิดเมนูได้จากหน้า ตั้งค่าโปรแกรม (โหมดโมดูล `smartrcm`)

## เปลี่ยน secret

สร้างค่าใหม่ เขียนทับทั้งสองไฟล์ด้วยค่าเดียวกัน แล้ว restart ทั้ง `smartrcm-web` และ web ของ BackOffice ticket ที่ออกไปแล้วใช้ไม่ได้ทันที (อายุแค่ 60 วินาทีอยู่แล้ว)
