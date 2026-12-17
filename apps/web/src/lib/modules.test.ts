import type { AccessSubject } from '@backoffice/contracts';
import type { Database } from '@backoffice/db';
import { describe, expect, it, vi } from 'vitest';
import { availableModules, availableSections, usableModules, moduleCodeForPath, moduleLabel, moduleRegistry, moduleSections, navigationFor, navigationFrom, visibleModules } from './modules';

const subject = (overrides: Partial<AccessSubject> = {}): AccessSubject => ({ authenticated: true, personId: 'p', roles: [], dataOwnerModules: [], ...overrides });
const hrefs = (value: AccessSubject) => navigationFor(value).map((item) => item.href);
const sectionHrefs = (code: string, value: AccessSubject) => moduleSections(code, value).map((section) => section.href);

describe('module registry', () => {
  it('lists SmartRCM for everyone, opening through the hand-off route, only while the link is configured', async () => {
    const entry = moduleRegistry.find((item) => item.code === 'smartrcm')!;
    expect(entry).toMatchObject({ href: '/smartrcm', openHref: '/api/smartrcm/launch', status: 'live' });
    expect(entry.visible({ authenticated: true, personId: 'p', roles: [], dataOwnerModules: [] } as never)).toBe(true);
    const before = process.env.SMARTRCM_SSO_SECRET;
    try {
      delete process.env.SMARTRCM_SSO_SECRET;
      await expect(entry.available!({} as never, {} as never)).resolves.toBe(false);
      process.env.SMARTRCM_SSO_SECRET = 'x'.repeat(40);
      await expect(entry.available!({} as never, {} as never)).resolves.toBe(true);
    } finally {
      if (before === undefined) delete process.env.SMARTRCM_SSO_SECRET; else process.env.SMARTRCM_SSO_SECRET = before;
    }
  });

  it('has unique codes and hrefs', () => {
    expect(new Set(moduleRegistry.map((entry) => entry.code)).size).toBe(moduleRegistry.length);
    expect(new Set(moduleRegistry.map((entry) => entry.href)).size).toBe(moduleRegistry.length);
  });

  it('shows one entry per module and only their own profile under HR to a user without roles', () => {
    expect(hrefs(subject())).toEqual(['/dashboard', '/requests', '/notifications', '/hr', '/access', '/rooms', '/leave', '/travel', '/fleet', '/mci', '/lab', '/money', '/smartrcm']);
    expect(sectionHrefs('access', subject())).toEqual(['/access/audit']);
    expect(sectionHrefs('hr', subject())).toEqual(['/hr/me']);
  });

  it('gives hr-reader the HR module with people and units only', () => {
    const reader = subject({ roles: [{ name: 'hr-reader', organizationId: 'unit-1' }] });
    expect(hrefs(reader)).toContain('/hr');
    expect(hrefs(reader).filter((href) => href.startsWith('/hr/'))).toEqual([]);
    expect(sectionHrefs('hr', reader)).toEqual(['/hr/people', '/hr/organizations', '/hr/me']);
    expect(sectionHrefs('access', reader)).toEqual(['/access/audit']);
  });

  it('shows import only to hospital-wide hr-manager data owners', () => {
    expect(sectionHrefs('hr', subject({ roles: [{ name: 'hr-manager', organizationId: null }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: ['hr'] }))).toContain('/hr/imports');
    const scoped = subject({ roles: [{ name: 'hr-manager', organizationId: 'unit-1' }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: [] });
    expect(sectionHrefs('hr', scoped)).not.toContain('/hr/imports');
    expect(sectionHrefs('hr', scoped)).not.toContain('/hr/employment-types');
    expect(sectionHrefs('hr', subject({ roles: [{ name: 'hr-manager', organizationId: null }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: ['hr'] }))).toContain('/hr/employment-types');
    expect(sectionHrefs('hr', scoped)).not.toContain('/hr/positions');
    expect(sectionHrefs('hr', subject({ roles: [{ name: 'hr-manager', organizationId: null }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: ['hr'] }))).toContain('/hr/positions');
    expect(sectionHrefs('access', scoped)).toEqual(['/access/roles', '/access/delegations', '/access/audit']);
  });

  it('keeps every section inside its module path', () => {
    for (const entry of moduleRegistry) for (const section of entry.sections ?? []) expect(section.href.startsWith(`${entry.href}/`)).toBe(true);
  });

  it('never puts planned modules in navigation, and lists them in visibleModules for ผู้ดูแลระบบ only', () => {
    expect(hrefs(subject())).not.toContain('/maintenance');
    expect(visibleModules(subject()).find((entry) => entry.code === 'maintenance')).toBeUndefined();
    expect(visibleModules(subject({ roles: [{ name: 'hr-manager', organizationId: null }] })).some((entry) => entry.status === 'planned')).toBe(false);
    expect(visibleModules(subject({ roles: [{ name: 'admin', organizationId: null }] })).find((entry) => entry.code === 'maintenance')?.status).toBe('planned');
  });

  it('puts room booking in everyone\'s navigation', () => {
    expect(hrefs(subject())).toContain('/rooms');
    expect(visibleModules(subject()).find((entry) => entry.code === 'room-booking')).toMatchObject({ status: 'live', group: 'services' });
  });

  it('splits room booking into sections, with approvals for the approver or module manager and room management by role', () => {
    const sections = (roles: { name: string; organizationId: string | null }[]) => moduleRegistry.find((entry) => entry.code === 'room-booking')!.sections!.filter((section) => section.visible(subject({ roles }))).map((section) => section.href);
    expect(sections([])).toEqual(['/rooms/dashboard', '/rooms/calendar', '/rooms/bookings']);
    expect(sections([{ name: 'room-booking-approver', organizationId: null }])).toContain('/rooms/approvals');
    expect(sections([{ name: 'room-manager', organizationId: null }])).toEqual(['/rooms/dashboard', '/rooms/calendar', '/rooms/bookings', '/rooms/approvals', '/rooms/manage']);
  });

  it('badges the room approvals tab with what waits for the approver', async () => {
    const approvals = moduleRegistry.find((entry) => entry.code === 'room-booking')!.sections!.find((section) => section.href === '/rooms/approvals')!;
    const query = vi.fn().mockResolvedValue([{ id: 'b1', reference: 'RB-2569-0001', roomName: 'ห้อง 1', title: 'ประชุม', status: 'PENDING', startMinute: 540, endMinute: 720, firstDate: '2026-11-05', lastDate: '2026-11-05', activeDayCount: 1, lastEndsAt: '2026-11-05 05:00:00', bookerName: null, bookerOrganizationName: null }]);
    expect(await approvals.badge!({ query } as unknown as Database, subject({ roles: [{ name: 'room-booking-approver', organizationId: null }] }))).toBe(1);
  });

  it('badges room booking with pending bookings only for approvers', async () => {
    const roomBooking = moduleRegistry.find((entry) => entry.code === 'room-booking')!;
    const row = { id: 'b1', reference: 'RB-2569-0001', roomName: 'ห้อง 1', title: 'ประชุม', status: 'PENDING', startMinute: 540, endMinute: 720, firstDate: '2026-11-05', lastDate: '2026-11-05', activeDayCount: 1, lastEndsAt: '2026-11-05 05:00:00', bookerName: null, bookerOrganizationName: null };
    const query = vi.fn().mockResolvedValue([row, { ...row, id: 'b2' }]);
    const database = { query } as unknown as Database;
    expect(await roomBooking.badge!(database, subject())).toBe(0);
    expect(query).not.toHaveBeenCalled();
    expect(await roomBooking.badge!(database, subject({ roles: [{ name: 'room-booking-approver', organizationId: null }] }))).toBe(2);
  });
});

describe('requests and notifications', () => {
  it('badges คำขอ with the requests waiting on the person, and การแจ้งเตือน with unread notices', async () => {
    const requests = moduleRegistry.find((entry) => entry.code === 'requests')!;
    const notifications = moduleRegistry.find((entry) => entry.code === 'notifications')!;
    expect(await requests.badge!({ query: vi.fn().mockResolvedValue([{ requestId: 'r1', moduleCode: 'leave' }, { requestId: 'r2', moduleCode: 'requests' }]) } as unknown as Database, subject())).toBe(2);
    expect(await notifications.badge!({ query: vi.fn().mockResolvedValue([{ total: 3 }]) } as unknown as Database, subject())).toBe(3);
    expect(await requests.badge!({ query: vi.fn() } as unknown as Database, subject({ personId: null }))).toBe(0);
  });

  it('leaves out คำขอ for someone who never made or was asked to approve a request', async () => {
    const codes = async (found: number) => (await availableModules(visibleModules(subject()), { query: vi.fn().mockResolvedValue([{ found }]) } as unknown as Database, subject())).map((entry) => entry.code);
    expect(await codes(0)).not.toContain('requests');
    expect(await codes(1)).toContain('requests');
  });

  it('keeps คำขอ when the check fails, since the page still guards itself', async () => {
    const modules = await availableModules(visibleModules(subject()), { query: vi.fn().mockRejectedValue(new Error('down')) } as unknown as Database, subject());
    expect(modules.map((entry) => entry.code)).toContain('requests');
  });

  it('puts each module\'s count on its menu item', () => {
    const items = navigationFrom(visibleModules(subject()), { leave: 2, requests: 0 });
    expect(items.find((item) => item.href === '/leave')?.badge).toBe(2);
    expect(items.find((item) => item.href === '/requests')?.badge).toBe(0);
    expect(items[0]).toEqual({ href: '/dashboard', label: 'dashboard', module: 'home', icon: 'home' });
  });

  it('opens อุบัติเหตุหมู่ at /mci/ops, so the menu never passes through the public /mci sign-in page (which re-mounted the whole app and made it flash)', () => {
    const item = navigationFrom(moduleRegistry.filter((entry) => entry.code === 'mass-casualty'))[1];
    expect(item).toMatchObject({ href: '/mci', openHref: '/mci/ops', module: 'mass-casualty' });
  });

  it('gives each menu item its module icon', () => {
    const items = navigationFrom(visibleModules(subject()));
    expect(items.find((item) => item.href === '/leave')?.icon).toBe('leave');
    expect(items.every((item) => item.icon)).toBe(true);
  });
});

describe('official travel module', () => {
  const manager = subject({ roles: [{ name: 'hr-manager', organizationId: null }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: ['hr'] });

  it('is live in the mine group with HR sections only for travel.manage', () => {
    expect(moduleRegistry.find((entry) => entry.code === 'official-travel')).toMatchObject({ status: 'live', group: 'mine', href: '/travel', labelKey: 'moduleTravel' });
    expect(sectionHrefs('official-travel', subject())).toEqual(['/travel/mine', '/travel/approvals']);
    expect(sectionHrefs('official-travel', manager)).toEqual(['/travel/mine', '/travel/approvals', '/travel/all', '/travel/settings']);
  });
});

describe('mass casualty module', () => {
  const manager = subject({ roles: [{ name: 'mci-manager', organizationId: null }] });
  /** An open เหตุ and the person's check-in as `role`, or none. */
  const database = (role: string | null) => ({ query: vi.fn(async (sql: string) => sql.includes("FROM mci_incident") ? [{ id: 'i-1' }] : role ? [{ commandRole: role, zoneId: 'er' }] : []) }) as unknown as Database;
  const section = (href: string) => moduleRegistry.find((entry) => entry.code === 'mass-casualty')!.sections!.find((entry) => entry.href === href)!;

  it('is live at /mci for everyone, with เหตุ and ตั้งค่า for the ผู้จัดการอุบัติเหตุหมู่ only', () => {
    expect(moduleRegistry.find((entry) => entry.code === 'mass-casualty')).toMatchObject({ status: 'live', group: 'services', href: '/mci', labelKey: 'moduleMassCasualty', icon: 'heart' });
    expect(sectionHrefs('mass-casualty', subject())).toEqual(['/mci/ops', '/mci/patients', '/mci/staff']);
    expect(sectionHrefs('mass-casualty', manager)).toEqual(['/mci/ops', '/mci/patients', '/mci/staff', '/mci/incidents', '/mci/settings']);
    expect(moduleCodeForPath('/mci/patients')).toBe('mass-casualty');
  });

  it('offers ผู้ป่วย to recorders and leads and กำลังคน to leads, never to plain staff', async () => {
    const staff = subject();
    expect(await section('/mci/patients').available!(database('STAFF'), staff)).toBe(false);
    expect(await section('/mci/patients').available!(database('RECORDER'), staff)).toBe(true);
    expect(await section('/mci/staff').available!(database('RECORDER'), staff)).toBe(false);
    expect(await section('/mci/staff').available!(database('ZONE_LEAD'), staff)).toBe(true);
    expect(await section('/mci/staff').available!(database('COMMANDER'), staff)).toBe(true);
    expect(await section('/mci/staff').available!(database(null), manager)).toBe(true);
  });
});

describe('fleet module', () => {
  const manager = subject({ roles: [{ name: 'fleet-manager', organizationId: null }] });
  const waitingRow = { id: 'f1', dispatchStatus: 'WAITING', headStatus: null, tripStatus: null };
  /** Three ใบ รอจัดรถ and two of the person's เที่ยวรถ today. */
  const database = () => ({ query: vi.fn(async (sql: string) => sql.startsWith('SELECT COUNT(*) AS count FROM fleet_trip') ? [{ count: 2 }] : [waitingRow, { ...waitingRow, id: 'f2' }, { ...waitingRow, id: 'f3' }]) }) as unknown as Database;

  it('is live in the services group, opening on my ใบ for everyone and on the dashboard for the หัวหน้าหมวด', () => {
    expect(moduleRegistry.find((entry) => entry.code === 'fleet')).toMatchObject({ status: 'live', group: 'services', href: '/fleet', labelKey: 'moduleFleet', icon: 'car' });
    // Whether someone drives comes from fleet_driver, so งานขับของฉัน passes this check for everyone and is narrowed by availableSections.
    expect(sectionHrefs('fleet', subject())).toEqual(['/fleet/mine', '/fleet/calendar', '/fleet/driving']);
    expect(sectionHrefs('fleet', manager)).toEqual(['/fleet/dashboard', '/fleet/mine', '/fleet/calendar', '/fleet/driving', '/fleet/settings']);
    expect(sectionHrefs('fleet', subject({ roles: [{ name: 'fleet-manager', organizationId: 'unit-1' }] }))).not.toContain('/fleet/dashboard');
    expect(moduleCodeForPath('/fleet/requests/1')).toBe('fleet');
  });

  it('lists งานขับของฉัน only for a person on the driver list', async () => {
    const driving = moduleRegistry.find((entry) => entry.code === 'fleet')!.sections!.find((entry) => entry.href === '/fleet/driving')!;
    const drivers = (found: boolean) => ({ query: vi.fn(async () => (found ? [{ found: 1 }] : [])) }) as unknown as Database;
    expect(await availableSections([driving], drivers(true), subject())).toEqual([driving]);
    expect(await availableSections([driving], drivers(false), subject())).toEqual([]);
    expect(await availableSections([driving], drivers(true), subject({ personId: null }))).toEqual([]);
    // Sections with no check of their own stay, and a failed check leaves the link in place, as for modules.
    const mine = moduleRegistry.find((entry) => entry.code === 'fleet')!.sections!.find((entry) => entry.href === '/fleet/mine')!;
    expect(await availableSections([mine, driving], { query: vi.fn(async () => { throw new Error('down'); }) } as unknown as Database, subject())).toEqual([mine, driving]);
  });

  it('badges รอจัดรถ for the หัวหน้าหมวด and today\'s เที่ยวรถ for a driver, summed on the module', async () => {
    const fleet = moduleRegistry.find((entry) => entry.code === 'fleet')!;
    expect(await fleet.badge!(database(), manager)).toBe(5);
    expect(await fleet.badge!(database(), subject())).toBe(2);
    expect(await fleet.badge!(database(), subject({ personId: null }))).toBe(0);
    const section = (href: string) => fleet.sections!.find((entry) => entry.href === href)!;
    expect(await section('/fleet/dashboard').badge!(database(), manager)).toBe(3);
    expect(await section('/fleet/driving').badge!(database(), subject())).toBe(2);
  });
});

describe('leave module', () => {
  const manager = subject({ roles: [{ name: 'hr-manager', organizationId: null }], dataOwnerModules: ['hr'], hospitalWideDataOwnerModules: ['hr'] });

  it('is live in the mine group with staff sections first and HR sections after', () => {
    expect(moduleRegistry.find((entry) => entry.code === 'leave')).toMatchObject({ status: 'live', group: 'mine', href: '/leave' });
    expect(sectionHrefs('leave', subject())).toEqual(['/leave/mine', '/leave/approvals', '/leave/calendar']);
    expect(sectionHrefs('leave', manager)).toEqual(['/leave/mine', '/leave/approvals', '/leave/calendar', '/leave/all', '/leave/settings', '/leave/holidays', '/leave/balances']);
  });

  it('counts the ใบลา waiting on the person on the อนุมัติการลา section', async () => {
    const approvals = moduleRegistry.find((entry) => entry.code === 'leave')!.sections!.find((section) => section.href === '/leave/approvals')!;
    const query = vi.fn().mockResolvedValue([{ requestId: 'r1' }]);
    expect(await approvals.badge!({ query } as unknown as Database, subject())).toBe(1);
  });

  it('badges the ใบลา waiting on the person', async () => {
    const leave = moduleRegistry.find((entry) => entry.code === 'leave')!;
    const query = vi.fn().mockResolvedValue([{ requestId: 'r1' }, { requestId: 'r2' }]);
    expect(await leave.badge!({ query } as unknown as Database, subject())).toBe(2);
    expect(await leave.badge!({ query } as unknown as Database, subject({ personId: null }))).toBe(0);
  });
});

describe('moduleLabel', () => {
  it('labels leave notifications', () => {
    expect(moduleLabel('leave')).toBe('การลา');
  });

  it('names the module that sent a notification', () => {
    expect(moduleLabel('room-booking')).toBe('จองห้องประชุม');
    expect(moduleLabel('requests')).toBe('คำขอ');
  });

  it('treats older notifications without a module as requests', () => {
    expect(moduleLabel(null)).toBe('คำขอ');
  });

  it('falls back to the system name for an unknown module', () => {
    expect(moduleLabel('not-registered')).toBe('ระบบสนับสนุนการทำงานภายในองค์กร (Back Office)');
  });

  it('opens inventory to hospital-wide supplies roles only, with sections by role', () => {
    const officer = subject({ roles: [{ name: 'inventory-officer', organizationId: null }] });
    const supervisor = subject({ roles: [{ name: 'inventory-supervisor', organizationId: null }] });
    expect(sectionHrefs('inventory', officer)).toEqual(['/inventory/stock', '/inventory/receipts', '/inventory/opening', '/inventory/items', '/inventory/vendors']);
    expect(sectionHrefs('inventory', supervisor)).toEqual(['/inventory/stock', '/inventory/opening']);
    expect(hrefs(officer)).toContain('/inventory');
    expect(hrefs(subject())).not.toContain('/inventory');
    expect(hrefs(subject({ roles: [{ name: 'inventory-officer', organizationId: 'ward-1' }] }))).not.toContain('/inventory');
  });
});

describe('moduleCodeForPath', () => {
  it('finds the module a page belongs to', () => {
    expect(moduleCodeForPath('/hr/people/1')).toBe('hr');
    expect(moduleCodeForPath('/rooms/bookings/new')).toBe('room-booking');
    expect(moduleCodeForPath('/leave')).toBe('leave');
  });

  it('treats the main page and unknown paths as home', () => {
    expect(moduleCodeForPath('/dashboard')).toBe('home');
    expect(moduleCodeForPath('/')).toBe('home');
    expect(moduleCodeForPath('/hrx')).toBe('home');
  });

  it('tags each navigation item with its module', () => {
    const items = navigationFor(subject());
    expect(items[0]).toMatchObject({ href: '/dashboard', module: 'home' });
    expect(items.find((item) => item.href === '/rooms')).toMatchObject({ module: 'room-booking' });
  });
});

describe('ไปราชการ approvals tab', () => {
  // canApprove asks for heads and ผู้แทน first, then for trips waiting on the person.
  const travelDb = (allowed: number, waiting: number) => ({ query: vi.fn(async (sql: string) => sql.includes('AS allowed') ? [{ allowed }] : Array.from({ length: waiting }, (_, index) => ({ requestId: `r${index}` }))) }) as unknown as Database;
  const hrefs = async (database: Database) => (await availableSections(moduleSections('official-travel', subject()), database, subject())).map((section) => section.href);

  it('shows อนุมัติไปราชการ only to someone who may approve a trip', async () => {
    expect(await hrefs(travelDb(0, 0))).toEqual(['/travel/mine']);
    expect(await hrefs(travelDb(1, 0))).toContain('/travel/approvals');
    expect(await hrefs(travelDb(0, 1))).toContain('/travel/approvals');
  });

  it('hides อนุมัติไปราชการ from a signed-in account with no person', async () => {
    const sections = await availableSections(moduleSections('official-travel', subject({ personId: null })), travelDb(1, 1), subject({ personId: null }));
    expect(sections.map((section) => section.href)).not.toContain('/travel/approvals');
  });

  it('keeps the tab when the check fails, since the page still guards itself', async () => {
    expect(await hrefs({ query: vi.fn().mockRejectedValue(new Error('down')) } as unknown as Database)).toContain('/travel/approvals');
  });
});

describe('admin module', () => {
  const admin = subject({ roles: [{ name: 'admin', organizationId: null }] });

  it('is shown only to ผู้ดูแลระบบ, with its sections in order', () => {
    expect(hrefs(subject())).not.toContain('/admin');
    expect(hrefs(subject({ roles: [{ name: 'hr-manager', organizationId: null }] }))).not.toContain('/admin');
    expect(hrefs(admin)).toContain('/admin');
    expect(sectionHrefs('admin', admin)).toEqual(['/admin/connections', '/admin/modules', '/admin/grants', '/admin/line', '/admin/appearance', '/admin/sign-in', '/admin/provider-links', '/admin/audit']);
  });

  it('gives an admin every manager section of other modules', () => {
    expect(sectionHrefs('hr', admin)).toContain('/hr/imports');
    expect(sectionHrefs('access', admin)).toContain('/access/roles');
    expect(sectionHrefs('leave', admin)).toContain('/leave/settings');
    expect(sectionHrefs('fleet', admin)).toContain('/fleet/settings');
    expect(sectionHrefs('inventory', admin)).toContain('/inventory/items');
  });

  it('drops switched-off modules from the menu but never the admin module', () => {
    const shown = usableModules(visibleModules(admin), { fleet: 'OFF', leave: 'OFF', admin: 'OFF' }, admin).map((entry) => entry.code);
    expect(shown).not.toContain('fleet');
    expect(shown).not.toContain('leave');
    expect(shown).toContain('admin');
  });

  it('shows a module in development only to ผู้ดูแลระบบ, its ผู้จัดการ and its ผู้ทดสอบ, marked as such', () => {
    const modes = { fleet: 'DEVELOPMENT', leave: 'ON' } as const;
    const codes = (value: AccessSubject) => usableModules(visibleModules(value), modes, value).map((entry) => entry.code);
    expect(codes(subject())).not.toContain('fleet');
    expect(codes(subject())).toContain('leave');
    expect(codes(subject({ roles: [{ name: 'fleet-tester', organizationId: null }] }))).toContain('fleet');
    expect(codes(subject({ roles: [{ name: 'fleet-manager', organizationId: null }] }))).toContain('fleet');
    expect(codes(subject({ roles: [{ name: 'leave-tester', organizationId: null }] }))).not.toContain('fleet');
    expect(codes(admin)).toContain('fleet');
    const navigation = navigationFrom(usableModules(visibleModules(admin), modes, admin), {}, modes);
    expect(navigation.find((item) => item.module === 'fleet')).toMatchObject({ development: true });
    expect(navigation.find((item) => item.module === 'leave')?.development).toBeUndefined();
  });

  it('labels the home page หน้าหลัก', () => {
    expect(navigationFor(subject())[0]).toMatchObject({ href: '/dashboard', label: 'dashboard' });
  });
});

describe('submit actions', () => {
  it('gives request modules a top submit action and leaves data-management modules without one', () => {
    const actions = Object.fromEntries(navigationFor(subject()).filter((item) => item.submitAction).map((item) => [item.module, item.submitAction]));
    expect(actions).toEqual({
      leave: { href: '/leave/new', label: 'leaveNew', icon: 'leave' },
      'official-travel': { href: '/travel/new', label: 'travelSubmitAction', icon: 'travel' },
      fleet: { href: '/fleet/new', label: 'fleetNew', icon: 'car' },
      'room-booking': { href: '/rooms/bookings/new', label: 'bookRoom', icon: 'room' }
    });
  });
});

describe('request forms open as a popup from the top button', () => {
  it('lists no request form as a sub-nav tab: the top button is the single entry point', () => {
    for (const entry of moduleRegistry.filter((item) => item.submitAction)) {
      expect((entry.sections ?? []).map((section) => section.href)).not.toContain(entry.submitAction!.href);
    }
  });

  it('has a popup form for every module with a submit action', async () => {
    const { requestFormModules } = await import('../components/request-form');
    expect([...requestFormModules].sort()).toEqual(moduleRegistry.filter((item) => item.submitAction).map((item) => item.code).sort());
  });
});

describe('Lab stock module', () => {
  const lab = () => moduleRegistry.find((entry) => entry.code === 'lab-inventory')!;
  const fakeDb = (rows: { role: string; section_id: string | null }[]) => ({ query: vi.fn(async (sql: string) => (sql.includes('lab_member') ? rows : [{ n: 0 }])) }) as unknown as Database;
  const shown = async (db: Database, value: AccessSubject) => (await availableSections(moduleSections('lab-inventory', value), db, value)).map((section) => section.href);

  it('registers lab-inventory at /lab as a live services module', () => {
    expect(lab()).toMatchObject({ href: '/lab', status: 'live', group: 'services', labelKey: 'moduleLabInventory' });
    expect(moduleCodeForPath('/lab/stock')).toBe('lab-inventory');
  });

  it('hides the module and its sections from a non-member', async () => {
    const db = fakeDb([]);
    expect(await availableModules([lab()], db, subject())).toEqual([]);
    expect(await shown(db, subject())).toEqual([]);
  });

  it('shows a STAFF member usage, requisitions and stock but not receipts or settings', async () => {
    const sections = await shown(fakeDb([{ role: 'STAFF', section_id: 's-1' }]), subject());
    expect(sections).toEqual(['/lab/usage', '/lab/requisitions', '/lab/stock']);
    expect(await availableModules([lab()], fakeDb([{ role: 'STAFF', section_id: 's-1' }]), subject())).toHaveLength(1);
  });

  it('shows the KEEPER receipts, opening and settings', async () => {
    expect(await shown(fakeDb([{ role: 'KEEPER', section_id: null }]), subject())).toEqual(['/lab/usage', '/lab/requisitions', '/lab/receipts', '/lab/stock', '/lab/opening', '/lab/settings']);
  });

  it('shows a lab-manager every section without membership', async () => {
    const manager = subject({ roles: [{ name: 'lab-manager', organizationId: null }] });
    expect(await shown(fakeDb([]), manager)).toEqual(['/lab/usage', '/lab/requisitions', '/lab/receipts', '/lab/stock', '/lab/opening', '/lab/settings']);
  });
});

describe('Smart Money module', () => {
  const money = () => moduleRegistry.find((entry) => entry.code === 'smart-money')!;
  const fakeDb = (pages: string[] | null) => ({ query: vi.fn(async (sql: string) => (sql.includes('money_member') ? (pages === null ? [] : pages.length ? pages.map((page) => ({ page })) : [{ page: null }]) : [])) }) as unknown as Database;
  const shown = async (db: Database, value: AccessSubject) => (await availableSections(moduleSections('smart-money', value), db, value)).map((section) => section.href);

  it('registers smart-money at /money as a live services module', () => {
    expect(money()).toMatchObject({ href: '/money', status: 'live', group: 'services', labelKey: 'moduleSmartMoney', descriptionKey: 'moduleSmartMoneyDescription', icon: 'coins' });
    expect(moduleCodeForPath('/money/dental')).toBe('smart-money');
  });

  it('hides the module from a non-member and from a member with no page', async () => {
    expect(await availableModules([money()], fakeDb(null), subject())).toEqual([]);
    expect(await availableModules([money()], fakeDb([]), subject())).toEqual([]);
    expect(await shown(fakeDb(null), subject())).toEqual([]);
  });

  it('shows a member their pages but not settings', async () => {
    expect(await availableModules([money()], fakeDb(['dental']), subject())).toHaveLength(1);
    expect(await shown(fakeDb(['dental']), subject())).toEqual(['/money/dental']);
    expect(await shown(fakeDb(['nhso']), subject())).toEqual(['/money/nhso']);
    expect(await shown(fakeDb(['fdh']), subject())).toEqual(['/money/fdh']);
    expect(await shown(fakeDb(['disability']), subject())).toEqual(['/money/disability']);
    expect(await shown(fakeDb(['ttm']), subject())).toEqual(['/money/ttm']);
    expect(await shown(fakeDb(['herb']), subject())).toEqual(['/money/herb']);
    expect(await shown(fakeDb(['physio']), subject())).toEqual(['/money/physio']);
    expect(await shown(fakeDb(['ofc']), subject())).toEqual(['/money/disability']);
    expect(await shown(fakeDb(['ipd']), subject())).toEqual(['/money/ipd']);
  });

  it('shows a money-manager every section without membership', async () => {
    const manager = subject({ roles: [{ name: 'money-manager', organizationId: null }] });
    expect(await shown(fakeDb(null), manager)).toEqual(['/money/dental', '/money/nhso', '/money/nhso/files', '/money/fdh', '/money/fdh/files', '/money/disability', '/money/disability/files', '/money/ttm', '/money/physio', '/money/herb', '/money/ipd', '/money/settings']);
    expect(await availableModules([money()], fakeDb(null), manager)).toHaveLength(1);
  });
});

describe('Mapping สิทธิ module', () => {
  const mapping = () => moduleRegistry.find((entry) => entry.code === 'pttype-mapping')!;

  it('registers pttype-mapping at /pttype-mapping as a live services module', () => {
    expect(mapping()).toMatchObject({ href: '/pttype-mapping', status: 'live', group: 'services', labelKey: 'modulePttypeMapping', descriptionKey: 'modulePttypeMappingDescription', icon: 'link' });
    expect(moduleCodeForPath('/pttype-mapping/history')).toBe('pttype-mapping');
  });

  it('shows the module and both sections to ผู้ดูแลระบบ and its ผู้จัดการ only', () => {
    expect(hrefs(subject())).not.toContain('/pttype-mapping');
    expect(hrefs(subject({ roles: [{ name: 'money-manager', organizationId: null }] }))).not.toContain('/pttype-mapping');
    expect(hrefs(subject({ roles: [{ name: 'pttype-mapping-manager', organizationId: null }] }))).toContain('/pttype-mapping');
    expect(sectionHrefs('pttype-mapping', subject({ roles: [{ name: 'admin', organizationId: null }] }))).toEqual(['/pttype-mapping/board', '/pttype-mapping/history']);
    expect(sectionHrefs('pttype-mapping', subject())).toEqual([]);
  });
});

describe('ระบบลงเวลา', () => {
  it('is live with settings, boxes and audit sections for the managers only', () => {
    expect(moduleRegistry.find((entry) => entry.code === 'attendance')).toMatchObject({ status: 'live', href: '/attendance', labelKey: 'moduleAttendance', icon: 'clock' });
    expect(sectionHrefs('attendance', subject())).toEqual([]);
    expect(sectionHrefs('attendance', subject({ roles: [{ name: 'attendance-manager', organizationId: null }] }))).toEqual(['/attendance/settings', '/attendance/devices', '/attendance/audit']);
    expect(sectionHrefs('attendance', subject({ roles: [{ name: 'attendance-auditor', organizationId: null }] }))).toEqual(['/attendance/audit']);
  });
});
