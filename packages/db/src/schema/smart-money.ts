import { boolean, char, date, datetime, decimal, index, int, longtext, mysqlEnum, mysqlTable, mediumtext, primaryKey, smallint, varchar } from 'drizzle-orm/mysql-core';

// Smart Money (migration 0038): เจ้าหน้าที่ Smart Money and the pages each may open. ผู้ดูแล are not listed here.
const uuid = (name: string) => varchar(name, { length: 36 });

export const moneyMembers = mysqlTable('money_member', { personId: uuid('person_id').primaryKey(), createdAt: datetime('created_at', { mode: 'date' }).notNull(), createdBy: uuid('created_by').notNull() });
export const moneyMemberPages = mysqlTable('money_member_page', { personId: uuid('person_id').notNull(), page: varchar('page', { length: 16 }).notNull() }, (t) => [primaryKey({ columns: [t.personId, t.page] })]);

// เงินโอน สปสช. (migration 0041): one report per หน่วยบริการ and ปีงบ; a new upload replaces it. `rows_json` is the sheet as the browser read it.
export const moneyNhsoDatasets = mysqlTable('money_nhso_dataset', {
  hcode: char('hcode', { length: 5 }).notNull(), fy: smallint('fy').notNull(), name: varchar('name', { length: 255 }).notNull(), region: varchar('region', { length: 255 }).notNull(),
  dateFrom: date('date_from', { mode: 'string' }), dateTo: date('date_to', { mode: 'string' }), fileName: varchar('file_name', { length: 255 }).notNull(),
  rowCount: int('row_count').notNull(), transferTotal: decimal('transfer_total', { precision: 15, scale: 2 }).notNull(), rowsJson: longtext('rows_json').notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.hcode, t.fy] })]);

/** ติดตามกองทุนย่อย FDH: one REP or STM document; the parsed document (with PID and names) is stored encrypted. */
export const moneyFdhDocuments = mysqlTable('money_fdh_document', {
  kind: mysqlEnum('kind', ['rep', 'stm']).notNull(), docNo: varchar('doc_no', { length: 100 }).notNull(), hcode: char('hcode', { length: 5 }),
  hname: varchar('hname', { length: 255 }).notNull(), period: varchar('period', { length: 50 }).notNull(), reportDate: date('report_date', { mode: 'string' }),
  fileName: varchar('file_name', { length: 255 }).notNull(), itemCount: int('item_count').notNull(), moneySum: decimal('money_sum', { precision: 15, scale: 2 }).notNull(),
  documentCiphertext: longtext('document_ciphertext').notNull(), uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.kind, t.docNo] })]);

/** Point ฟื้นฟูผู้พิการ (migration 0043): one service row per เลขที่อ้างอิง; the parsed record (เลขบัตร, name, HN …) is stored encrypted. */
export const moneyDpRecords = mysqlTable('money_dp_record', {
  ref: varchar('ref', { length: 100 }).primaryKey(), fy: smallint('fy').notNull(), serviceDate: date('service_date', { mode: 'string' }).notNull(),
  claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), eligible: decimal('eligible', { precision: 15, scale: 2 }).notNull(), flagged: boolean('flagged').notNull(),
  recordCiphertext: mediumtext('record_ciphertext').notNull(), uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [index('money_dp_record_fy').on(t.fy, t.serviceDate)]);

/** One uploaded file per ปีงบ (its parts share one upload id). */
export const moneyDpUploads = mysqlTable('money_dp_upload', {
  uploadId: char('upload_id', { length: 36 }).notNull(), fy: smallint('fy').notNull(), fileName: varchar('file_name', { length: 255 }).notNull(), rowCount: int('row_count').notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date', fsp: 6 }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.uploadId, t.fy] }), index('money_dp_upload_fy').on(t.fy, t.uploadedAt)]);

/** Monitor IMC (migration 0044): one service line of the ทะเบียนคนไข้ IMC per line key (sha-256 of HN, date, ครั้งที่ and รหัสบริการ); the parsed line (name, HN …) is stored encrypted. */
export const moneyImcVisits = mysqlTable('money_imc_visit', {
  lineKey: char('line_key', { length: 64 }).primaryKey(), serviceDate: date('service_date', { mode: 'string' }).notNull(), code: varchar('code', { length: 20 }).notNull(),
  claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), recordCiphertext: mediumtext('record_ciphertext').notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [index('money_imc_visit_date').on(t.serviceDate)]);

/** One REP individual line (REP No., Trans ID, ลำดับที่); HN, PID and name are inside the encrypted record. */
export const moneyImcReps = mysqlTable('money_imc_rep', {
  repNo: varchar('rep_no', { length: 30 }).notNull(), transId: varchar('trans_id', { length: 30 }).notNull(), itemNo: int('item_no').notNull(),
  serviceDate: date('service_date', { mode: 'string' }).notNull(), claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), paid: decimal('paid', { precision: 15, scale: 2 }).notNull(),
  recordCiphertext: mediumtext('record_ciphertext').notNull(), uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.repNo, t.transId, t.itemNo] }), index('money_imc_rep_date').on(t.serviceDate)]);

/** Monitor Instrument OFC (migration 0046): one Data Instrument line of an OFC REP; `vn` is the REP's SEQ NO. No name, HN or PID. */
export const moneyOfcReps = mysqlTable('money_ofc_rep', {
  repNo: varchar('rep_no', { length: 30 }).notNull(), tranId: varchar('tran_id', { length: 30 }).notNull(), itemNo: int('item_no').notNull(), vn: varchar('vn', { length: 20 }).notNull(),
  serviceDate: date('service_date', { mode: 'string' }), adpCode: varchar('adp_code', { length: 15 }).notNull(), itemName: varchar('item_name', { length: 255 }).notNull(),
  qty: decimal('qty', { precision: 12, scale: 2 }).notNull(), claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), paid: decimal('paid', { precision: 15, scale: 2 }).notNull(),
  deny: varchar('deny', { length: 10 }).notNull(), errorCode: varchar('error_code', { length: 100 }).notNull(), uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.repNo, t.tranId, t.itemNo] }), index('money_ofc_rep_vn').on(t.vn), index('money_ofc_rep_date').on(t.serviceDate)]);

/** One row of an OFC Statement (พึงรับ): ค่าอวัยวะฯ (`inst`) and พึงรับทั้งหมด per SEQ NO (`vn`). */
export const moneyOfcStms = mysqlTable('money_ofc_stm', {
  docNo: varchar('doc_no', { length: 40 }).notNull(), repNo: varchar('rep_no', { length: 30 }).notNull(), vn: varchar('vn', { length: 20 }).notNull(), serviceDate: date('service_date', { mode: 'string' }),
  claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), inst: decimal('inst', { precision: 15, scale: 2 }).notNull(), total: decimal('total', { precision: 15, scale: 2 }).notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.docNo, t.repNo, t.vn] }), index('money_ofc_stm_vn').on(t.vn)]);

/** Monitor IPD (migration 0048): one admission of an IP e-Claim REP (Detail). Matched to the Statement by AN; no name, HN or PID. */
export const moneyIpdReps = mysqlTable('money_ipd_rep', {
  repNo: varchar('rep_no', { length: 30 }).notNull(), tranId: varchar('tran_id', { length: 30 }).notNull(), an: varchar('an', { length: 20 }).notNull(),
  admitDate: date('admit_date', { mode: 'string' }), dischargeDate: date('discharge_date', { mode: 'string' }), drg: varchar('drg', { length: 10 }).notNull(),
  adjrw2: decimal('adjrw2', { precision: 10, scale: 4 }).notNull(), rate: decimal('rate', { precision: 12, scale: 2 }).notNull(), claim: decimal('claim', { precision: 15, scale: 2 }).notNull(),
  net: decimal('net', { precision: 15, scale: 2 }).notNull(), errorCode: varchar('error_code', { length: 100 }).notNull(), fund: varchar('fund', { length: 30 }).notNull(),
  inscl: varchar('inscl', { length: 10 }).notNull(), remark: varchar('remark', { length: 100 }).notNull(), uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.repNo, t.tranId] }), index('money_ipd_rep_an').on(t.an), index('money_ipd_rep_discharge').on(t.dischargeDate)]);

/** One admission of an IPUCS Statement; `kind` is normal (ข้อมูลปกติ) or appeal (ข้อมูลอุทธรณ์). */
export const moneyIpdStms = mysqlTable('money_ipd_stm', {
  docNo: varchar('doc_no', { length: 40 }).notNull(), kind: varchar('kind', { length: 10 }).notNull(), repNo: varchar('rep_no', { length: 30 }).notNull(), an: varchar('an', { length: 20 }).notNull(),
  tranId: varchar('tran_id', { length: 30 }).notNull(), admitDate: date('admit_date', { mode: 'string' }), dischargeDate: date('discharge_date', { mode: 'string' }), inscl: varchar('inscl', { length: 10 }).notNull(),
  claim: decimal('claim', { precision: 15, scale: 2 }).notNull(), adjrw2: decimal('adjrw2', { precision: 10, scale: 4 }).notNull(), rate: decimal('rate', { precision: 12, scale: 2 }).notNull(),
  salary: decimal('salary', { precision: 15, scale: 2 }).notNull(), paid: decimal('paid', { precision: 15, scale: 2 }).notNull(), total: decimal('total', { precision: 15, scale: 2 }).notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
}, (t) => [primaryKey({ columns: [t.docNo, t.kind, t.repNo, t.an] }), index('money_ipd_stm_an').on(t.an), index('money_ipd_stm_discharge').on(t.dischargeDate)]);

/** The Statement's own totals (รายงานพึงรับ); หักเงินเดือน สป. exists only per document. */
export const moneyIpdStmDocs = mysqlTable('money_ipd_stm_doc', {
  docNo: varchar('doc_no', { length: 40 }).primaryKey(), cases: int('cases').notNull(), adjrw2: decimal('adjrw2', { precision: 12, scale: 4 }).notNull(),
  paid: decimal('paid', { precision: 15, scale: 2 }).notNull(), salaryDeduct: decimal('salary_deduct', { precision: 15, scale: 2 }).notNull(),
  uploadedAt: datetime('uploaded_at', { mode: 'date' }).notNull(), uploadedBy: uuid('uploaded_by').notNull()
});
