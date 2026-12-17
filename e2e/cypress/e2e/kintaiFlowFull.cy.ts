const ts = Date.now();
const NEW_STAFF_EMAIL = `e2e.staff.${ts}@example.com`;
const NEW_STAFF_NO = `EMP-9${String(ts).slice(-2)}`;
const REGISTER_EMAIL = `e2e.owner.${ts}@example.com`;

const utcDay = (offsetDays: number) => new Date(Date.now() + offsetDays * 86400000).toISOString().slice(0, 10);
const reiwaLabel = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `令和${y - 2018}年${m}月${d}日`;
};

const loginAs = (roleButton: 'Store Manager' | 'Staff Member' | 'Organization Owner') => {
  cy.visit('/login');
  cy.contains('button', roleButton).click();
  cy.url({ timeout: 15000 }).should('include', '/app/dashboard');
  cy.contains('Welcome', { timeout: 15000 }).should('be.visible');
};

const sidebarNav = (label: string) => {
  cy.get('nav[aria-label="Main navigation"]').contains('a', label).click();
};

const kioskTypePin = (digits: string) => {
  cy.get('main button').contains('button', /^C$/).click();
  for (const d of digits) {
    cy.get('main button').contains('button', new RegExp(`^${d}$`)).click();
  }
};

describe('Kintai Flow full E2E', () => {
  beforeEach(() => {
    cy.viewport(1280, 800);
  });

  it('public: landing, invalid login message, organization registration', () => {
    cy.visit('/');
    cy.contains('Shifts and attendance, without the mistakes.').should('be.visible');
    cy.contains('Try Demo as Manager').should('be.visible');
    cy.contains('Try Demo as Staff').should('be.visible');
    cy.contains('Store Kiosk').should('be.visible');

    // Invalid credentials should show the translated domain error, not a network error
    cy.visit('/login');
    cy.get('input[type="email"]').clear().type('nobody@demo.kintai.example');
    cy.get('input[type="password"]').clear().type('wrong-password-123');
    cy.contains('button', 'Sign in').click();
    cy.get('[role="alert"]').should('be.visible').and('contain', 'Invalid email or password');

    // Register a fresh organization -> logs in as OWNER
    cy.visit('/register');
    cy.get('input[placeholder="Company Name (Japanese)"]').type('テスト商事');
    cy.get('input[placeholder="Company Kana"]').type('てすとしょうじ');
    cy.get('input[placeholder="Company Name (English)"]').type('Test Trading Co');
    cy.get('input[placeholder="Store Name (Japanese)"]').type('本店');
    cy.get('input[placeholder="Store Name (English)"]').type('Main Store');
    cy.get('input[placeholder="Owner Name (e.g. Tanaka Ichiro)"]').type('山田 太郎');
    cy.get('input[placeholder="Owner Name (Romaji)"]').type('Yamada Taro');
    cy.get('input[type="email"]').type(REGISTER_EMAIL);
    cy.get('input[type="password"]').type('OwnerPass2026!');
    cy.contains('button', 'Create Organization').click();
    cy.url({ timeout: 15000 }).should('include', '/app/dashboard');
    cy.contains('Welcome, Yamada Taro', { timeout: 15000 }).should('be.visible');
    cy.contains('Organization Owner').should('be.visible');
  });

  it('kiosk: rejects invalid PIN, punches in and lands on that employee dashboard, then punches out', () => {
    cy.visit('/kiosk/sakura-shibuya');
    cy.contains('Cafe Sakura Shibuya', { timeout: 15000 }).should('be.visible');
    // Staff cards are loaded from the employee directory, filtered by store
    cy.contains('main button', 'Suzuki Haruki', { timeout: 10000 }).should('be.visible');
    cy.contains('main button', 'Casual staff · EMP-005').should('be.visible');
    cy.contains('main button', 'Watanabe Yuna').should('not.exist');

    cy.contains('main button', 'Suzuki Haruki').click();
    cy.contains('Demo PIN: 1005').should('be.visible');
    kioskTypePin('9999');
    cy.get('main').contains('button', 'Clock In').click();
    cy.contains('Invalid PIN for the selected employee').should('be.visible');

    kioskTypePin('1005');
    cy.get('main').contains('button', 'Clock In').click();
    cy.url({ timeout: 15000 }).should('include', '/app/dashboard');
    cy.contains('Welcome, Suzuki Haruki', { timeout: 15000 }).should('be.visible');
    cy.contains('Staff').should('be.visible');

    cy.visit('/kiosk/sakura-shibuya');
    cy.contains('main button', 'Suzuki Haruki', { timeout: 10000 }).click();
    kioskTypePin('1005');
    cy.get('main').contains('button', 'Clock Out').click();
    cy.contains(/Clocked Out at \d{2}:\d{2} JST/, { timeout: 10000 }).should('be.visible');

    cy.visit('/kiosk/sakura-shinjuku');
    cy.contains('main button', 'Watanabe Yuna', { timeout: 10000 }).should('be.visible');
    cy.contains('main button', 'Suzuki Haruki').should('not.exist');
  });

  it('staff: role restrictions, requests, attendance, clock and my shifts', () => {
    loginAs('Staff Member');

    // Sidebar hides manager/owner items
    cy.get('nav[aria-label="Main navigation"]').within(() => {
      cy.contains('a', 'Dashboard').should('be.visible');
      cy.contains('a', 'My Shifts').should('be.visible');
      cy.contains('a', 'Payroll').should('not.exist');
      cy.contains('a', 'Employees').should('not.exist');
      cy.contains('a', 'Shift Board').should('not.exist');
      cy.contains('a', 'Audit Trail').should('not.exist');
    });

    // Direct URL to payroll shows 403 (and session survives the reload)
    cy.visit('/app/payroll');
    cy.contains('403', { timeout: 15000 }).should('be.visible');
    cy.contains('Permission denied').should('be.visible');

    // Requests: time off -> submit -> cancel
    sidebarNav('Requests');
    cy.url().should('include', '/app/requests');
    cy.get('main h1').should('contain', 'Requests');
    cy.get('form select').eq(0).select('TIME_OFF');
    cy.get('form input[type="date"]').clear().type(utcDay(12));
    cy.get('form input[placeholder="Reason..."]').type('E2E time off');
    cy.get('form').contains('button', 'Submit Request').click();
    cy.contains('Request submitted').should('be.visible');
    cy.contains('tr', 'E2E time off').within(() => {
      cy.contains('Pending Approval').should('be.visible');
      cy.contains('button', 'Cancel').click();
    });
    cy.contains('tr', 'E2E time off').contains('Cancelled').should('be.visible');

    // Requests: swap with a colleague picked from directory
    cy.get('form select').eq(0).select('SWAP');
    cy.get('form select').eq(1).find('option').then((opts) => {
      const values = [...opts].map((o) => (o as HTMLOptionElement).value).filter(Boolean);
      expect(values.length).to.be.greaterThan(0);
      cy.get('form select').eq(1).select(values[0]);
    });
    cy.get('form select').eq(2).should('not.be.disabled');
    cy.get('form select').eq(2).find('option').then((opts) => {
      const values = [...opts].map((o) => (o as HTMLOptionElement).value).filter(Boolean);
      expect(values.length).to.be.greaterThan(0);
      cy.get('form select').eq(2).select(values[0]);
    });
    cy.get('form input[placeholder="Reason..."]').type('E2E swap');
    cy.get('form').contains('button', 'Submit Request').click();
    cy.contains('Request submitted').should('be.visible');
    cy.contains('tr', 'E2E swap').within(() => {
      cy.contains('button', 'Cancel').click();
    });
    cy.contains('tr', 'E2E swap').contains('Cancelled').should('be.visible');

    // Requests: give away shift
    cy.get('form select').eq(0).select('GIVE_AWAY');
    cy.get('form select').eq(1).find('option').then((opts) => {
      const values = [...opts].map((o) => (o as HTMLOptionElement).value).filter(Boolean);
      expect(values.length).to.be.greaterThan(0);
      cy.get('form select').eq(1).select(values[0]);
    });
    cy.get('form input[placeholder="Reason..."]').type('E2E give away');
    cy.get('form').contains('button', 'Submit Request').click();
    cy.contains('Request submitted').should('be.visible');
    cy.contains('tr', 'E2E give away').contains('Waiting for Colleague').should('be.visible');
    cy.contains('tr', 'E2E give away').within(() => {
      cy.contains('button', 'Cancel').click();
    });
    cy.contains('tr', 'E2E give away').contains('Cancelled').should('be.visible');

    // Attendance: staff cannot edit
    sidebarNav('Attendance');
    cy.url().should('include', '/app/attendance');
    cy.get('tbody tr').should('have.length.greaterThan', 0);
    cy.get('tbody').contains('button', 'Edit').should('not.exist');

    // Clock: full cycle + state persists across reload
    sidebarNav('Clock In/Out');
    cy.url().should('include', '/app/clock');
    cy.get('main').contains('button', /^Clock In$/).click();
    cy.contains('On duty').should('be.visible');
    cy.reload();
    cy.contains('On duty', { timeout: 15000 }).should('be.visible');
    cy.contains('Elapsed Duty').should('be.visible');
    cy.get('main').contains('button', 'Start Break').click();
    cy.contains('On break').should('be.visible');
    cy.get('main').contains('button', 'End Break').click();
    cy.contains('On duty').should('be.visible');
    cy.get('main').contains('button', 'Clock Out').click();
    cy.contains('Shift completed').should('be.visible');
    // After clocking out, the staff member can punch in again without reloading
    cy.get('main').contains('button', /^Clock In$/).should('not.be.disabled').click();
    cy.contains('On duty').should('be.visible');
    cy.get('main').contains('button', 'Clock Out').click();
    cy.contains('Shift completed').should('be.visible');

    // My Shifts uses JST formatting (HH:mm)
    sidebarNav('My Shifts');
    cy.url().should('include', '/app/my-shifts');
    cy.contains('17:00 – 23:30').should('be.visible');

    // Notifications page loads
    cy.get('a[aria-label="Notifications"]').click();
    cy.url().should('include', '/app/notifications');
    cy.get('main h1').should('contain', 'Notifications');
  });

  it('manager: schedule guard, attendance edit, requests decisions, employees, payroll, settings', () => {
    loginAs('Store Manager');
    cy.contains('Welcome, Sato Kentaro').should('be.visible');

    // Shift Board: compliance guard renders translated violations, no untranslated key
    sidebarNav('Shift Board');
    cy.url().should('include', '/app/schedule');
    cy.contains('Compliance Guard', { timeout: 15000 }).should('be.visible');
    cy.contains('violations.').should('not.exist');
    cy.contains('Less than 11 hours of rest between shifts').should('be.visible');

    // Smart fill preview
    cy.contains('button', 'Smart Fill Preview').click();
    cy.contains(/Smart-fill ready: \d+ open shift suggestion\(s\)/).should('be.visible');

    // Fix break -> error count drops from 2 ERR to 1 ERR
    // (warning count can be 1 or 2 depending on time of day because the seeded live shift
    // can be less than 11h before Mei's next morning shift)
    cy.contains(/2 ERR \/ [1-9]\d* WARN/).should('be.visible');
    cy.contains('button', 'Add Required Break').first().click();
    cy.contains('Break updated').should('be.visible');
    cy.contains(/1 ERR \/ [1-9]\d* WARN/, { timeout: 10000 }).should('be.visible');

    // Publish is blocked while a compliance error remains
    cy.contains('button', 'Publish Week').should('be.disabled');

    // Copy last week
    cy.contains('button', 'Copy Last Week').click();
    cy.contains(/Copied \d+ shift\(s\) from last week/).should('be.visible');

    // Attendance edit modal: JST prefill, inline error keeps modal open, valid edit saves
    sidebarNav('Attendance');
    cy.url().should('include', '/app/attendance');
    cy.get('tbody tr').first().contains('button', 'Edit').click();
    cy.contains('Edit Attendance Timestamp (Audited)').should('be.visible');
    const jstHour = Number(
      new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', hour12: false }).format(new Date()),
    );
    cy.get('div.fixed input[type="datetime-local"]').first().invoke('val').then((val) => {
      const v = String(val);
      expect(v).to.match(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
      const hh = Number(v.slice(11, 13));
      expect([jstHour, (jstHour + 23) % 24, (jstHour + 1) % 24]).to.include(hh);
    });
    const setLocalInput = ($el: JQuery<HTMLElement>, value: string) => {
      const input = $el[0] as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(input.ownerDocument.defaultView!.HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    // Force an invalid range (clock-in after clock-out) -> inline error, modal stays open, input preserved
    cy.get('div.fixed input[type="datetime-local"]').first().then(($el) => setLocalInput($el, '2099-01-01T00:00'));
    cy.get('input[placeholder="Explanation required..."]').type('E2E invalid range');
    cy.contains('div.fixed button', 'Save').click();
    cy.get('div.fixed [role="alert"]').should('be.visible').and('contain', 'Clock-out must be after clock-in');
    cy.get('input[placeholder="Explanation required..."]').should('have.value', 'E2E invalid range');
    cy.contains('div.fixed button', 'Cancel').click();
    cy.get('div.fixed').should('not.exist');

    // Seeded recent record: JST prefill 17:00 (not UTC 08:00) and successful save
    const seededDay = utcDay(-3);
    cy.contains('tbody tr', seededDay).within(() => {
      cy.contains('button', 'Edit').click();
    });
    cy.get('div.fixed input[type="datetime-local"]').eq(0).should('have.value', `${seededDay}T17:00`);
    cy.get('div.fixed input[type="datetime-local"]').eq(1).should('have.value', `${seededDay}T23:30`);
    cy.get('input[placeholder="Explanation required..."]').type('E2E edit verification');
    cy.contains('div.fixed button', 'Save').click();
    cy.contains('Attendance updated (audited)').should('be.visible');
    cy.contains('tbody tr', seededDay).should('contain', 'EDITED');

    // Requests: approve PAID_LEAVE, reject SWAP with required comment
    sidebarNav('Requests');
    cy.contains('tr', 'Paid Leave').within(() => {
      cy.contains('button', 'Approve').click();
    });
    cy.contains('tr', 'Paid Leave', { timeout: 10000 }).contains('Approved').should('be.visible');
    cy.contains('tr', 'University seminar').within(() => {
      cy.contains('button', 'Reject').click();
    });
    cy.get('input[placeholder="Rejection comment (required)"]:visible').should('be.visible');
    cy.contains('button', 'OK').should('be.disabled');
    cy.get('input[placeholder="Rejection comment (required)"]:visible').type('Please reschedule');
    cy.contains('button', 'OK').click();
    cy.contains('tr', 'University seminar', { timeout: 10000 }).within(() => {
      cy.contains('Rejected').should('be.visible');
      cy.contains('Please reschedule').should('be.visible');
    });

    // Employees: add a staff member, then deactivate, then duplicate email error
    sidebarNav('Employees');
    cy.url().should('include', '/app/employees');
    cy.contains('button', '+ Add Staff Member').click();
    cy.contains('h2', 'Add Staff Member').should('be.visible');
    cy.get('input[placeholder="Last Name (e.g. Tanaka)"]').type('Yamada');
    cy.get('input[placeholder="First Name (e.g. Hanako)"]').type('Taro');
    cy.get('input[placeholder="Kana Last"]').type('やまだ');
    cy.get('input[placeholder="Kana First"]').type('たろう');
    cy.get('input[placeholder="Romaji"]').type('Yamada Taro');
    cy.get('input[placeholder="Email"]').type(NEW_STAFF_EMAIL);
    cy.get('input[placeholder="Password (min 8 chars)"]').type('TestPass123!');
    cy.get('input[placeholder="Employee No. (e.g. EMP-010)"]').type(NEW_STAFF_NO);
    cy.get('div.fixed input[type="date"]').type('1998-05-20');
    cy.get('input[placeholder="Phone (e.g. 090-1234-5678)"]').type('090-1234-5678');
    cy.get('input[placeholder="Postal code (e.g. 150-0002)"]').type('150-0002');
    cy.get('input[placeholder="Address"]').type('Tokyo Shibuya');
    cy.contains('div.fixed button', 'Save').click();
    cy.contains('Employee added').should('be.visible');
    cy.contains('tr', 'Yamada Taro').should('be.visible').within(() => {
      cy.contains('ACTIVE').should('be.visible');
      cy.contains('button', 'Deactivate').click();
    });
    cy.contains('Yamada Taro: RETIRED').should('be.visible');
    cy.contains('tr', 'Yamada Taro').contains('RETIRED').should('be.visible');

    cy.contains('button', '+ Add Staff Member').click();
    cy.get('input[placeholder="Last Name (e.g. Tanaka)"]').type('Dup');
    cy.get('input[placeholder="First Name (e.g. Hanako)"]').type('User');
    cy.get('input[placeholder="Kana Last"]').type('でゅぷ');
    cy.get('input[placeholder="Kana First"]').type('ゆーざー');
    cy.get('input[placeholder="Romaji"]').type('Dup User');
    cy.get('input[placeholder="Email"]').type(NEW_STAFF_EMAIL);
    cy.get('input[placeholder="Password (min 8 chars)"]').type('TestPass123!');
    cy.get('input[placeholder="Employee No. (e.g. EMP-010)"]').type('EMP-950');
    cy.get('div.fixed input[type="date"]').type('1998-05-20');
    cy.get('input[placeholder="Phone (e.g. 090-1234-5678)"]').type('090-1234-5678');
    cy.get('input[placeholder="Postal code (e.g. 150-0002)"]').type('150-0002');
    cy.get('input[placeholder="Address"]').type('Tokyo Shibuya');
    cy.contains('div.fixed button', 'Save').click();
    cy.contains('This email is already registered').should('be.visible');

    // Compliance + Audit (no verify button for manager)
    sidebarNav('Compliance');
    cy.contains('Compliance Score').should('be.visible');
    cy.contains('36 Agreement Monitor').should('be.visible');
    sidebarNav('Audit Trail');
    cy.get('tbody tr').should('have.length.greaterThan', 0);
    cy.contains('button', 'Verify SHA-256 Chain').should('not.exist');

    // Payroll: calculate, exports, confirm
    cy.intercept('GET', '**/payroll/periods/*/export.csv*').as('exportCsv');
    sidebarNav('Payroll');
    cy.url().should('include', '/app/payroll');
    cy.contains('button', '(OPEN)').click();
    cy.contains('button', 'Calculate Payroll').click();
    cy.contains('Payroll recalculated').should('be.visible');
    cy.contains('button', 'Export Shift-JIS CSV').click();
    cy.wait('@exportCsv').its('response.statusCode').should('eq', 200);
    cy.contains('button', 'Export UTF-8 BOM CSV').click();
    cy.wait('@exportCsv').its('response.statusCode').should('eq', 200);
    cy.contains('button', 'Confirm & Lock').click();
    cy.contains('Period confirmed and locked').should('be.visible');
    cy.contains('button', 'Reopen Period').should('not.exist');

    // Settings: theme + language
    sidebarNav('Settings');
    cy.get('main select').eq(0).select('dark');
    cy.get('html').should('have.class', 'dark');
    cy.get('main select').eq(1).select('ja');
    cy.get('main h1').should('contain', '設定');
    cy.get('main select').eq(0).select('light');
    cy.get('main select').eq(1).select('en');
    cy.get('main h1').should('contain', 'Settings');
    cy.get('html').should('not.have.class', 'dark');
  });

  it('owner: reopen payroll period, verify audit chain, employee management, schedule', () => {
    loginAs('Organization Owner');
    cy.contains('Welcome, Tanaka Ichiro').should('be.visible');
    cy.contains('Multi-Store Governance & Payroll Control').should('be.visible');

    // Payroll: reopen a confirmed period with required reason, then re-confirm
    sidebarNav('Payroll');
    cy.url().should('include', '/app/payroll');
    cy.get('button').filter(':contains("(CONFIRMED)")').first().click();
    cy.contains('button', 'Reopen Period', { timeout: 10000 }).should('be.visible').click();
    cy.get('input[placeholder="Reopen reason (required)"]').should('be.visible');
    cy.contains('button', 'Reopen Period').last().should('be.disabled');
    cy.get('input[placeholder="Reopen reason (required)"]').type('E2E correction');
    cy.contains('button', 'Reopen Period').last().should('not.be.disabled').click();
    cy.contains('Period reopened').should('be.visible');
    cy.contains('button', 'Confirm & Lock', { timeout: 10000 }).click();
    cy.contains('Period confirmed and locked').should('be.visible');

    // Audit: chain verification available to owner
    sidebarNav('Audit Trail');
    cy.contains('button', 'Verify SHA-256 Chain').click();
    cy.contains(/Chain Intact \(\d+\)/, { timeout: 10000 }).should('be.visible');

    // Employees: owner can create managers (role option visible) and close modal
    sidebarNav('Employees');
    cy.contains('button', '+ Add Staff Member').click();
    cy.contains('h2', 'Add Staff Member').should('be.visible');
    cy.get('div.fixed select').should('contain', 'MANAGER');
    cy.contains('div.fixed button', 'Cancel').click();

    // Schedule accessible for owner
    sidebarNav('Shift Board');
    cy.contains('Compliance Guard', { timeout: 15000 }).should('be.visible');

    // Notifications page + logout
    cy.get('a[aria-label="Notifications"]').click();
    cy.url().should('include', '/app/notifications');
    cy.get('aside').contains('button', 'Log out').click();
    cy.url({ timeout: 10000 }).should('include', '/login');
  });

  it('manager: scoped deactivate buttons, era toggle, payroll CSV content', () => {
    loginAs('Store Manager');

    // Deactivate is role-scoped: hidden for OWNER and for self, shown for STAFF
    sidebarNav('Employees');
    cy.get('tbody tr').should('have.length.greaterThan', 0);
    cy.contains('tbody tr', 'EMP-001').find('button:contains("Deactivate")').should('not.exist');
    cy.contains('tbody tr', 'EMP-002').find('button:contains("Deactivate")').should('not.exist');
    cy.contains('tbody tr', 'EMP-003').within(() => {
      cy.contains('button', 'Deactivate').should('exist');
    });

    // Era toggle: default shows Reiwa label, unchecking shows ISO date
    sidebarNav('Payroll');
    const closedPeriodStart = utcDay(-60);
    const openPeriodStart = utcDay(-30);
    cy.contains('button', new RegExp(`${reiwaLabel(closedPeriodStart)}\\(.\\) \\(CONFIRMED\\)`), { timeout: 10000 }).should(
      'be.visible',
    );
    sidebarNav('Settings');
    cy.contains('label', 'Japanese Era Dates').find('input[type="checkbox"]').should('be.checked').uncheck();
    sidebarNav('Payroll');
    cy.contains('button', `${closedPeriodStart} (CONFIRMED)`, { timeout: 10000 }).should('be.visible');
    cy.contains('button', new RegExp(`${openPeriodStart} \\((CONFIRMED|OPEN)\\)`)).should('be.visible');
    cy.contains('令和').should('not.exist');

    // CSV export content via API (token from demo login)
    const apiBase = 'http://localhost:4000/api/v1';
    cy.request('POST', `${apiBase}/auth/demo`, { role: 'MANAGER' }).then((loginRes) => {
      const token = loginRes.body.accessToken as string;
      const auth = { Authorization: `Bearer ${token}` };
      cy.request({ url: `${apiBase}/payroll/periods`, headers: auth }).then((periodsRes) => {
        const periods = periodsRes.body.data as { id: string; startDate: string; status: string }[];
        const target = periods[0];
        const pid = target.id;
        // Make sure summaries exist even when this spec runs standalone on a fresh seed
        if (target.status === 'OPEN') {
          cy.request({
            method: 'POST',
            url: `${apiBase}/payroll/periods/${pid}/calculate`,
            headers: auth,
          });
        }

        // UTF-8 standard English layout: BOM, headers, row content, filename
        cy.request({
          url: `${apiBase}/payroll/periods/${pid}/export.csv?encoding=utf8&lang=en`,
          headers: auth,
        }).then((res) => {
          expect(res.status).to.eq(200);
          expect(String(res.headers['content-type'])).to.include('charset=utf-8');
          expect(String(res.headers['content-disposition'])).to.match(/payroll_\d{6}_[a-z0-9_-]+_utf8\.csv/);
          // Cypress text-decodes the body and strips the UTF-8 BOM (raw ef bb bf verified at HTTP level)
          expect(res.body.startsWith('EmployeeNo,Name,')).to.eq(true);
          expect(res.body).to.include('EmployeeNo,Name,Store,WorkDays,NetMinutes,OvertimeMinutes');
          expect(res.body).to.match(/EMP-003,Sato Kenji,/);
        });

        // UTF-8 layout A: accounting-style compact headers
        cy.request({
          url: `${apiBase}/payroll/periods/${pid}/export.csv?encoding=utf8&lang=en&layout=a`,
          headers: auth,
        }).then((res) => {
          expect(res.status).to.eq(200);
          expect(res.body).to.include('EmpNo,Name,Days,WorkHours,OTHours,NightHours');
        });

        // Shift_JIS layout A Japanese: CP932 charset + Japanese headers
        cy.request({
          url: `${apiBase}/payroll/periods/${pid}/export.csv?encoding=sjis&lang=ja&layout=a`,
          headers: auth,
        }).then((res) => {
          expect(res.status).to.eq(200);
          expect(String(res.headers['content-type'])).to.include('Shift_JIS');
          expect(String(res.headers['content-disposition'])).to.include('_sjis.csv');
        });
      });
    });
  });

  it('staff mobile: bottom navigation shows My Shifts and mobile card list is used', () => {
    cy.viewport(390, 844);
    loginAs('Staff Member');

    cy.get('nav.fixed.bottom-0').should('be.visible').within(() => {
      cy.contains('a', 'My Shifts').should('be.visible');
      cy.contains('a', 'Dashboard').should('be.visible');
      cy.contains('a', 'Requests').should('be.visible');
      cy.contains('a', 'Settings').should('be.visible');
      cy.contains('Shift Board').should('not.exist');
    });

    cy.get('nav.fixed.bottom-0').contains('a', 'My Shifts').click();
    cy.url().should('include', '/app/my-shifts');
    cy.contains('17:00 – 23:30').should('be.visible');

    cy.get('nav.fixed.bottom-0 a[aria-label="Clock In/Out"]').click();
    cy.url().should('include', '/app/clock');

    // Attendance on mobile renders cards instead of the desktop table
    cy.visit('/app/attendance');
    cy.get('main table', { timeout: 15000 }).should('not.be.visible');
    cy.get('main div.sm\\:hidden').should('be.visible');
    cy.get('main div.sm\\:hidden').contains(utcDay(-3)).should('be.visible');
  });

  it('kiosk: register a new cafe store, punch there, and it persists after reload', () => {
    const suffix = String(ts).slice(-5);
    const storeCode = `e2e-cafe-${suffix}`;
    const storeName = `E2E Cafe ${suffix}`;

    cy.visit('/kiosk/sakura-shibuya');
    cy.contains('h1', 'Cafe Sakura Shibuya', { timeout: 15000 }).should('be.visible');

    cy.contains('header button', '+ Register Cafe / Store').click();
    cy.get('div.fixed form input[placeholder="Cafe / Store Name (EN)"]').type(storeName);
    cy.get('div.fixed form input[placeholder="Cafe / Store Name (JA)"]').type(`E2Eカフェ${suffix}`);
    cy.get('div.fixed form input[placeholder="URL Code (e.g. cafe-kyoto)"]').type(storeCode);
    cy.get('div.fixed form select').select('Osaka');
    cy.get('div.fixed form button[type="submit"]').click();

    cy.url({ timeout: 15000 }).should('include', `/kiosk/${storeCode}`);
    cy.contains('h1', storeName).should('be.visible');
    cy.contains('button', storeName).should('be.visible');
    cy.get('main button img[src*="/images/washi_staff_"]', { timeout: 10000 }).should('have.length', 4);
    cy.contains('main button', /EMP-\d{3}/).should('be.visible');
    cy.get('main').should('not.contain', 'Watanabe Yuna');

    // Punch in (auto-login redirects to that employee dashboard) then return to punch out
    cy.contains(/Demo PIN: \d{4}/).invoke('text').then((pinText) => {
      const pin = /\d{4}/.exec(String(pinText))![0];
      kioskTypePin(pin);
      cy.get('main').contains('button', 'Clock In').click();
      cy.url({ timeout: 15000 }).should('include', '/app/dashboard');
      cy.contains('Welcome', { timeout: 15000 }).should('be.visible');
      cy.visit(`/kiosk/${storeCode}`);
      cy.contains('h1', storeName, { timeout: 15000 }).should('be.visible');
      kioskTypePin(pin);
      cy.get('main').contains('button', 'Clock Out').click();
      cy.contains(/Clocked Out at \d{2}:\d{2} JST/, { timeout: 10000 }).should('be.visible');
    });

    // Fresh mount loads the registered store from the API
    cy.visit(`/kiosk/${storeCode}`);
    cy.contains('h1', storeName, { timeout: 15000 }).should('be.visible');
    cy.contains('button', storeName).should('be.visible');
  });

  it('notifications: approval creates an unread staff notification, mark all read clears it', () => {
    let baseline = 0;
    cy.intercept({ method: 'GET', url: /\/api\/v1\/notifications$/ }).as('notifList');
    loginAs('Staff Member');

    cy.get('a[aria-label="Notifications"]').click();
    cy.url().should('include', '/app/notifications');
    cy.wait('@notifList').then((interception) => {
      const raw = interception.response?.body;
      const body = (typeof raw === 'string' ? JSON.parse(raw) : raw) as { data: unknown[] } | undefined;
      baseline = (body?.data ?? []).length;
      cy.get('main h1').should('contain', 'Notifications');
      cy.get('main div.p-4.rounded-xl').should('have.length', baseline);
    });

    sidebarNav('Requests');
    cy.get('form select').eq(0).select('TIME_OFF');
    cy.get('form input[type="date"]').clear().type(utcDay(13));
    cy.get('form input[placeholder="Reason..."]').type('E2E notify approval');
    cy.get('form').contains('button', 'Submit Request').click();
    cy.contains('Request submitted').should('be.visible');

    cy.get('aside').contains('button', 'Log out').click();
    cy.url({ timeout: 10000 }).should('include', '/login');

    loginAs('Store Manager');
    sidebarNav('Requests');
    cy.contains('tr', 'E2E notify approval').within(() => {
      cy.contains('button', 'Approve').click();
    });
    cy.contains('tr', 'E2E notify approval', { timeout: 10000 }).contains('Approved').should('be.visible');

    cy.get('aside').contains('button', 'Log out').click();
    cy.url({ timeout: 10000 }).should('include', '/login');

    loginAs('Staff Member');
    cy.get('a[aria-label="Notifications"]').click();
    cy.url().should('include', '/app/notifications');
    cy.wait('@notifList');
    cy.then(() => {
      cy.get('main div.p-4.rounded-xl').should('have.length', baseline + 1);
    });
    cy.get('main div.p-4.rounded-xl').first().within(() => {
      cy.contains('Request Approved').should('be.visible');
      cy.contains('Unread').should('be.visible');
    });
    cy.contains('button', 'Mark all read').click();
    cy.get('main div.p-4.rounded-xl').first().contains('Unread').should('not.exist');
    cy.get('main div.p-4.rounded-xl').first().contains('Read').should('be.visible');
    cy.get('main').contains('Unread').should('not.exist');
  });

  it('command palette: Ctrl+K filters, navigates, and closes on backdrop click', () => {
    loginAs('Store Manager');

    cy.get('body').type('{ctrl}k');
    cy.get('div.fixed.z-50 input[placeholder="Search..."]').should('be.visible').type('payroll');
    cy.get('div.fixed.z-50 button').contains('Payroll').click();
    cy.url().should('include', '/app/payroll');
    cy.get('div.fixed.z-50').should('not.exist');

    cy.get('body').type('{ctrl}k');
    cy.get('div.fixed.z-50 input[placeholder="Search..."]').should('be.visible').and('have.value', '').type('employees');
    cy.get('div.fixed.z-50 button').contains('Employees').click();
    cy.url().should('include', '/app/employees');
    cy.get('div.fixed.z-50').should('not.exist');

    // Non-matching query yields no result buttons; backdrop click closes palette
    cy.get('body').type('{ctrl}k');
    cy.get('div.fixed.z-50 input[placeholder="Search..."]').should('be.visible').type('zzzz');
    cy.get('div.fixed.z-50 button').should('not.exist');
    cy.get('div.fixed.z-50').click('topLeft');
    cy.get('div.fixed.z-50').should('not.exist');
  });
});
