# เมนู SmartRCM และการเข้าโดยไม่ต้อง login ซ้ำ

**คำขอ (wasan, 2026-12-13):** "อยากให้มีเมนู/ลิงก์ SmartRCM ใน BackOffice ถ้า login ด้วย provider ที่ backoffice แล้วให้เข้าได้เลย ไม่ต้อง login อีก"

## ตัดสินใจ

- SmartRCM On Web (V231, พอร์ตเป็น Linux container) อยู่ใต้ `/smartrcm` บน host เดียวกัน จึงส่งต่อด้วย cookie ที่ scope แค่ path นั้น ไม่ต้องมี token ใน URL
- เข้าได้ทันทีเฉพาะ session ที่เปิดด้วย Provider ID หรือ ThaID (ยืนยันเลขบัตรแล้ว) จึงเพิ่ม `user_session.sign_in_method` (migration 0047, additive) session รหัสผ่านไปหน้า login ของ SmartRCM
- จับคู่บุคลากรกับบัญชี HOSxP ด้วยเลขบัตร (`opduser.cid`, สำรองด้วย `officer.officer_cid`) โดยส่งแค่ HMAC ของเลขบัตร SmartRCM คำนวณ HMAC ของ CID ในบัญชีที่ใช้งานอยู่แล้วเทียบ ไม่มีเลขบัตรออกจาก BackOffice
- BackOffice ไม่อ่านตาราง HOSxP ใหม่ (ไม่ต้องเพิ่ม GRANT ให้ `backoffice_api`) การ lookup อยู่ที่ SmartRCM ซึ่งต่อ HOSxP อยู่แล้ว
- เมนูเห็นทุกคน (สิทธิ์จริงตัดสินที่บัญชี HOSxP) และแสดงเฉพาะเมื่อตั้ง secret แล้ว ปิดได้ด้วยโหมดโมดูล

รายละเอียดรูปแบบ ticket การติดตั้ง และการเปลี่ยน secret: `docs/runbooks/smartrcm.md`
