const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'mailcraft.db');
const db = new Database(dbPath);

// Enable foreign keys and WAL mode for high performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      role TEXT NOT NULL,
      avatar TEXT,
      outlook_connected INTEGER DEFAULT 0,
      outlook_email TEXT DEFAULT '',
      outlook_type TEXT DEFAULT 'work', -- 'work' (office.com) or 'personal' (live.com)
      outlook_password TEXT DEFAULT '',
      outlook_tenant_id TEXT DEFAULT 'common',
      outlook_client_id TEXT DEFAULT '',
      outlook_access_token TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      role TEXT NOT NULL,
      avatar TEXT,
      is_favorite INTEGER DEFAULT 0,
      tags TEXT
    );

    CREATE TABLE IF NOT EXISTS recipient_groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      to_contact_ids TEXT NOT NULL, -- JSON array of contact IDs
      cc_contact_ids TEXT NOT NULL  -- JSON array of contact IDs
    );

    CREATE TABLE IF NOT EXISTS emails (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      to_recipients TEXT NOT NULL, -- JSON array of email objects [{name, email}]
      cc_recipients TEXT DEFAULT '[]', -- JSON array of email objects
      bcc_recipients TEXT DEFAULT '[]',
      attachments TEXT DEFAULT '[]', -- JSON array of attachment objects
      status TEXT NOT NULL, -- 'draft', 'scheduled', 'sent', 'cancelled', 'failed'
      scheduled_time DATETIME,
      sent_at DATETIME,
      outlook_message_id TEXT,
      sync_status TEXT DEFAULT 'synced',
      error_message TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      original_name TEXT NOT NULL,
      filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      path TEXT NOT NULL,
      uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      prompt TEXT NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      suggested_to_dept TEXT,
      suggested_cc_dept TEXT
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL, -- 'user' or 'assistant'
      content TEXT NOT NULL,
      draft_snapshot TEXT, -- JSON containing subject, body, to, cc
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code TEXT NOT NULL,
      purpose TEXT DEFAULT 'login',
      expires_at DATETIME NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Safe schema migrations
  const userColumns = db.prepare(`PRAGMA table_info(users)`).all().map(c => c.name);
  if (!userColumns.includes('outlook_email')) {
    db.exec(`ALTER TABLE users ADD COLUMN outlook_email TEXT DEFAULT ''`);
  }
  if (!userColumns.includes('outlook_type')) {
    db.exec(`ALTER TABLE users ADD COLUMN outlook_type TEXT DEFAULT 'work'`);
  }
  if (!userColumns.includes('outlook_password')) {
    db.exec(`ALTER TABLE users ADD COLUMN outlook_password TEXT DEFAULT ''`);
  }

  // Create inbox_tasks and weekly task sheet tables for tracking weekly assigned tasks from Prasanna Gunji
  db.exec(`
    CREATE TABLE IF NOT EXISTS inbox_tasks (
      id TEXT PRIMARY KEY,
      sender_email TEXT NOT NULL,
      day_of_week INTEGER NOT NULL,
      day_name TEXT NOT NULL,
      technology TEXT DEFAULT 'Web Development',
      react_points TEXT NOT NULL,
      task_points TEXT NOT NULL,
      raw_subject TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS weekly_task_sheets (
      id TEXT PRIMARY KEY,
      sheet_name TEXT NOT NULL,
      sender_email TEXT NOT NULL,
      recipient_lead TEXT NOT NULL,
      technology TEXT DEFAULT 'Web Development',
      raw_email_text TEXT,
      sync_source TEXT DEFAULT 'Prasanna Gunji Outlook Sync',
      total_days INTEGER DEFAULT 5,
      holiday_info TEXT DEFAULT '[]',
      is_active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS weekly_task_days (
      id TEXT PRIMARY KEY,
      sheet_id TEXT NOT NULL,
      day_number INTEGER NOT NULL,
      day_name TEXT NOT NULL,
      is_holiday INTEGER DEFAULT 0,
      holiday_reason TEXT DEFAULT '',
      topics_covered TEXT NOT NULL,
      assigned_tasks TEXT NOT NULL,
      completed_react TEXT NOT NULL,
      completed_tasks TEXT NOT NULL,
      pending_tasks TEXT DEFAULT '[]',
      challenges TEXT DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed initial weekly task sheet from Prasanna Gunji if none exists
  const sheetCount = db.prepare('SELECT COUNT(*) as count FROM weekly_task_sheets').get();
  if (sheetCount.count === 0) {
    const sheetId = 'sheet-nexora-active';
    db.prepare(`
      INSERT INTO weekly_task_sheets (id, sheet_name, sender_email, recipient_lead, technology, raw_email_text, sync_source, total_days, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      sheetId,
      'Nexora Project Weekly Sprint (Monday - Friday)',
      'prasanna.gunji@nybinfotech.com',
      'nafisa.khanam@nybinfotech.com',
      'Web Development',
      'Nexora project sprint plan (Monday to Friday).',
      'Nexora Live Project',
      5
    );

    const insertDay = db.prepare(`
      INSERT INTO weekly_task_days (id, sheet_id, day_number, day_name, is_holiday, holiday_reason, topics_covered, assigned_tasks, completed_react, completed_tasks)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const nexoraDays = [
      {
        num: 1, name: 'Monday',
        tc: ['Core application shell layout and navigation header setup', 'Reusable dashboard card components and clean grid structure', 'REST API service integration for loading primary records', 'Client state management with loading and error fallbacks', 'Responsive desktop and mobile layout styling checks'],
        at: ['Designed and built the main application shell and sidebar layout', 'Connected backend API endpoints to display live project data', 'Configured loading skeleton indicators and empty-state banners', 'Added responsive breakpoints for mobile and tablet viewports', 'Verified clean local build and pushed Monday progress updates'],
        cr: ['Completed primary dashboard layout and navigation controls', 'Finalized REST API service integration for core records', 'Stabilized loading states and error fallback views', 'Applied responsive styling across desktop and mobile screens', 'Verified zero console errors across active workflows'],
        ct: ['Built clean dashboard interface with reusable UI components', 'Integrated live backend endpoints and verified JSON payloads', 'Resolved spacing and alignment issues on smaller viewports', 'Tested state transitions during loading and error scenarios', 'Committed Monday development milestones to team branch']
      },
      {
        num: 2, name: 'Tuesday',
        tc: ['Interactive form controls and multi-field state handling', 'Client-side input validation and inline error messaging', 'Dynamic search filtering and table sorting controls', 'User profile details view and edit workflow setup', 'Cross-component data synchronization and cleanup'],
        at: ['Built user profile creation and edit form interfaces', 'Implemented field validation rules and clear alert messages', 'Added instant search and category filters to data tables', 'Tested form submission payloads and state reset behavior', 'Reviewed updated UI components and staged Tuesday commits'],
        cr: ['Completed profile management form layout and validation rules', 'Implemented real-time search filtering across data views', 'Configured inline validation alerts for required fields', 'Synchronized form submission states with UI feedback toasts', 'Tested cross-browser behavior and pushed Tuesday updates'],
        ct: ['Developed responsive user profile and onboarding forms', 'Connected search input state to filter displayed records', 'Verified form validation handling for edge-case inputs', 'Fixed minor alignment glitches in form action buttons', 'Staged clean Tuesday feature updates for team review']
      },
      {
        num: 3, name: 'Wednesday',
        tc: ['Role-based access guards and conditional view rendering', 'Pagination and server-side query parameter integration', 'Toast notification system and confirmation dialog flows', 'Data export formatting and clipboard copy utilities', 'API error recovery and retry flow improvements'],
        at: ['Implemented permission-based UI controls for user roles', 'Integrated pagination parameters with the backend list API', 'Added confirmation dialogs before destructive delete actions', 'Configured structured data copy and export helpers', 'Tested network retry flows and pushed Wednesday commits'],
        cr: ['Finalized role-based access rendering across main views', 'Completed paginated API fetching and page switch controls', 'Integrated clean toast notifications and confirmation modals', 'Stabilized clipboard export utilities across modern browsers', 'Verified API failure recovery and pushed clean updates'],
        ct: ['Built role checks to protect admin-only action buttons', 'Connected pagination controls with live backend queries', 'Added confirmation prompts to prevent accidental deletions', 'Tested rich copy-paste export workflows end to end', 'Committed and pushed Wednesday milestone updates']
      },
      {
        num: 4, name: 'Thursday',
        tc: ['Performance optimization and memoized list rendering', 'Theme persistence using browser local storage', 'Modal accessibility, keyboard shortcuts, and focus management', 'File attachment upload validation and preview chips', 'UI polish across light and dark workspace themes'],
        at: ['Optimized heavy list filtering to eliminate UI lag', 'Configured persistent light and dark theme preferences', 'Added keyboard submit shortcuts and modal focus handling', 'Implemented attachment upload checks and preview badges', 'Verified visual consistency across light and dark modes'],
        cr: ['Completed rendering optimization on large data lists', 'Finalized persistent theme switching across browser reloads', 'Enhanced modal accessibility and keyboard navigation', 'Stabilized attachment upload handling and file previews', 'Verified visual polish across light and dark themes'],
        ct: ['Improved filtering responsiveness on multi-row tables', 'Persisted user theme selection cleanly in localStorage', 'Added Enter-key shortcuts and escape handling in modals', 'Tested file attachment uploads and removal controls', 'Staged clean Thursday performance and UI refinements']
      },
      {
        num: 5, name: 'Friday',
        tc: ['End-to-end sprint regression testing across all modules', 'Production bundle optimization and asset verification', 'Cross-viewport QA checks on mobile and desktop screens', 'Code cleanup and removal of unused helper logic', 'Weekly release summary preparation and staging deployment'],
        at: ['Executed complete functional regression checks across screens', 'Verified production build bundle size and zero warnings', 'Fixed final responsive spacing tweaks on mobile viewports', 'Cleaned up codebase and standardized component structure', 'Prepared weekly release build and pushed final updates'],
        cr: ['Completed full sprint regression testing across workflows', 'Verified clean production build with zero bundle errors', 'Finalized responsive layout QA on desktop and mobile', 'Completed code cleanup and utility standardization', 'Prepared final weekly deliverables for team sign-off'],
        ct: ['Tested all primary user journeys from input to export', 'Generated and verified clean production Vite bundle', 'Resolved remaining responsive layout edge cases', 'Removed redundant code and verified linter checks', 'Pushed final Friday commits for staging deployment']
      }
    ];

    for (const d of nexoraDays) {
      insertDay.run(
        `day-nexora-${d.num}`, sheetId, d.num, d.name, 0, '',
        JSON.stringify(d.tc), JSON.stringify(d.at), JSON.stringify(d.cr), JSON.stringify(d.ct)
      );
    }
  }

  // Ensure Syed Mahammad Althaf profile details are up to date
  db.prepare(`
    UPDATE users 
    SET name = 'Syed Mahammad Althaf',
        role = 'Associate software Engineer',
        department = 'Web Development',
        email = 'althaf.syed@nybinfotech.com',
        outlook_email = 'althaf.syed@nybinfotech.com'
    WHERE id = 'usr-althaf'
  `).run();

  // Upsert Senior Leads: Prasanna Gunji and Nafisa Khanam Pathan into contacts
  const upsertLead = db.prepare(`
    INSERT INTO contacts (id, name, email, department, role, avatar, is_favorite, tags)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      email = excluded.email,
      department = excluded.department,
      role = excluded.role,
      avatar = excluded.avatar,
      is_favorite = excluded.is_favorite,
      tags = excluded.tags
  `);

  upsertLead.run(
    'c-prasanna',
    'Prasanna Gunji',
    'prasanna.gunji@nybinfotech.com',
    'Web Development',
    'Senior Technical Lead & Mentor',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80',
    1,
    'Lead, Mentor, Daily EOD TO, Weekly Tasks'
  );

  upsertLead.run(
    'c-nafisa',
    'Nafisa Khanam Pathan',
    'nafisa.khanam@nybinfotech.com',
    'Operations & Management',
    'Project Manager & Delivery Lead',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80',
    1,
    'Management, Daily EOD TO, Operations'
  );

  // Update Daily Evening EOD Group to have Prasanna Gunji and Nafisa Khanam Pathan
  db.prepare(`
    UPDATE recipient_groups
    SET name = 'Daily Evening EOD Status Group',
        description = 'Direct report to Prasanna Gunji and Nafisa Khanam Pathan with Web Development leads',
        to_contact_ids = ?,
        cc_contact_ids = ?
    WHERE id = 'grp-evening'
  `).run(JSON.stringify(['c-prasanna', 'c-nafisa']), JSON.stringify(['c-1', 'c-2']));

  // Seed default company users if empty
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (id, name, email, department, role, avatar, outlook_connected)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(
      'usr-althaf',
      'Syed Mahammad Althaf',
      'althaf.syed@nybinfotech.com',
      'Web Development',
      'Associate software Engineer',
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
      1
    );

    insertUser.run(
      'usr-sarah',
      'Sarah Jenkins',
      'sarah.j@nexusenterprise.com',
      'Operations',
      'VP of Operations',
      'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
      1
    );

    insertUser.run(
      'usr-rajesh',
      'Rajesh Sharma',
      'rajesh.s@nexusenterprise.com',
      'Leadership',
      'Engineering Director',
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
      1
    );

    insertUser.run(
      'usr-priya',
      'Priya Nair',
      'priya.n@nexusenterprise.com',
      'Quality Assurance',
      'Lead QA Engineer',
      'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
      1
    );
  }

  // Seed company directory contacts (15+ people)
  const contactCount = db.prepare('SELECT COUNT(*) as count FROM contacts').get();
  if (contactCount.count === 0) {
    const insertContact = db.prepare(`
      INSERT INTO contacts (id, name, email, department, role, avatar, is_favorite, tags)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const directory = [
      {
        id: 'c-1',
        name: 'Rajesh Sharma',
        email: 'rajesh.s@nexusenterprise.com',
        department: 'Leadership',
        role: 'Engineering Director',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Management, Director, Daily CC'
      },
      {
        id: 'c-2',
        name: 'Priya Nair',
        email: 'priya.n@nexusenterprise.com',
        department: 'Quality Assurance',
        role: 'Lead QA Engineer',
        avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'QA, Testing, Daily CC'
      },
      {
        id: 'c-3',
        name: 'Vikram Patel',
        email: 'vikram.p@nexusenterprise.com',
        department: 'Product',
        role: 'Principal Product Manager',
        avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Product, Roadmap, Daily TO'
      },
      {
        id: 'c-4',
        name: 'Michael Chen',
        email: 'michael.c@nexusenterprise.com',
        department: 'Engineering',
        role: 'Senior Fullstack Engineer',
        avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Engineering, Frontend, Daily TO'
      },
      {
        id: 'c-5',
        name: 'Sarah Jenkins',
        email: 'sarah.j@nexusenterprise.com',
        department: 'Operations',
        role: 'VP of Operations & Delivery',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Management, Operations, Daily CC'
      },
      {
        id: 'c-6',
        name: 'Elena Rostova',
        email: 'elena.r@nexusenterprise.com',
        department: 'Engineering',
        role: 'Cloud Architect & DevOps Lead',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'DevOps, Infrastructure, AWS, Azure'
      },
      {
        id: 'c-7',
        name: 'Kevin Brooks',
        email: 'kevin.b@nexusenterprise.com',
        department: 'Engineering',
        role: 'Backend Systems Lead',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Engineering, Backend, API, DB'
      },
      {
        id: 'c-8',
        name: 'Ananya Deshmukh',
        email: 'ananya.d@nexusenterprise.com',
        department: 'Engineering',
        role: 'Frontend UI/UX Specialist',
        avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'Engineering, React, Tailwind'
      },
      {
        id: 'c-9',
        name: 'Sneha Reddy',
        email: 'sneha.r@nexusenterprise.com',
        department: 'Quality Assurance',
        role: 'SDET & Automation Engineer',
        avatar: 'https://images.unsplash.com/photo-1567532939604-b6b5b0db2604?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'QA, Automation, Cypress, Playwright'
      },
      {
        id: 'c-10',
        name: 'David Miller',
        email: 'david.m@nexusenterprise.com',
        department: 'Client Services',
        role: 'Director of Client Relations',
        avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'Clients, Deliverables, External'
      },
      {
        id: 'c-11',
        name: 'Marcus Vance',
        email: 'marcus.v@nexusenterprise.com',
        department: 'Leadership',
        role: 'Executive Managing Director',
        avatar: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=120&auto=format&fit=crop&q=80',
        is_favorite: 1,
        tags: 'Executive, Board, Strategic'
      },
      {
        id: 'c-12',
        name: 'James O’Connor',
        email: 'james.o@nexusenterprise.com',
        department: 'Security & Compliance',
        role: 'Chief Information Security Officer',
        avatar: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'Security, Compliance, SOC2'
      },
      {
        id: 'c-13',
        name: 'Aarti Verma',
        email: 'aarti.v@nexusenterprise.com',
        department: 'Product',
        role: 'Agile Coach & Scrum Master',
        avatar: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'Scrum, Sprints, Standup'
      },
      {
        id: 'c-14',
        name: 'Fatima Zahra',
        email: 'fatima.z@nexusenterprise.com',
        department: 'People & HR',
        role: 'HR & Talent Operations Manager',
        avatar: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'HR, Leaves, Administration'
      },
      {
        id: 'c-15',
        name: 'Lucas Dupont',
        email: 'lucas.d@nexusenterprise.com',
        department: 'Design',
        role: 'Lead Product Designer',
        avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&auto=format&fit=crop&q=80',
        is_favorite: 0,
        tags: 'Design, Figma, UX'
      }
    ];

    for (const c of directory) {
      insertContact.run(c.id, c.name, c.email, c.department, c.role, c.avatar, c.is_favorite, c.tags);
    }
  }

  // Seed default recipient preset groups
  const groupCount = db.prepare('SELECT COUNT(*) as count FROM recipient_groups').get();
  if (groupCount.count === 0) {
    const insertGroup = db.prepare(`
      INSERT INTO recipient_groups (id, name, description, to_contact_ids, cc_contact_ids)
      VALUES (?, ?, ?, ?, ?)
    `);

    insertGroup.run(
      'grp-evening',
      'Daily Evening EOD Status Group',
      'Standard end-of-day daily report group (Product + Engineering Leads with Management CC)',
      JSON.stringify(['c-3', 'c-4', 'c-7']), // TO: Vikram, Michael, Kevin
      JSON.stringify(['c-1', 'c-2', 'c-5'])  // CC: Rajesh, Priya, Sarah
    );

    insertGroup.run(
      'grp-dev-qa',
      'Core Engineering & QA Squad',
      'Direct sprint delivery team and QA verification leads',
      JSON.stringify(['c-4', 'c-7', 'c-8']), // TO: Michael, Kevin, Ananya
      JSON.stringify(['c-2', 'c-9', 'c-6'])  // CC: Priya, Sneha, Elena
    );

    insertGroup.run(
      'grp-exec',
      'Executive Leadership Briefing',
      'Weekly summaries and executive escalation group',
      JSON.stringify(['c-11', 'c-5']),       // TO: Marcus, Sarah
      JSON.stringify(['c-1', 'c-10'])        // CC: Rajesh, David
    );

    insertGroup.run(
      'grp-client',
      'Client Milestone Delivery Group',
      'External sprint release and client communication',
      JSON.stringify(['c-10', 'c-3']),       // TO: David, Vikram
      JSON.stringify(['c-5', 'c-1'])         // CC: Sarah, Rajesh
    );
  }

  // Seed templates
  const templateCount = db.prepare('SELECT COUNT(*) as count FROM templates').get();
  if (templateCount.count === 0) {
    const insertTemplate = db.prepare(`
      INSERT INTO templates (id, title, category, prompt, subject, body, suggested_to_dept, suggested_cc_dept)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertTemplate.run(
      'tpl-1',
      'Daily Evening Status Report (EOD)',
      'Daily Operations',
      'Draft an end-of-day update summarizing completed tasks, blockers resolved, and priorities planned for tomorrow morning.',
      '[Daily EOD Update] Progress Report & Tomorrow Plan - {{Date}}',
      `Dear Team,

Please find the summary of key deliverables and accomplishments completed today:

1. Key Accomplishments:
• Completed core API integrations and validated payloads with staging backend.
• Resolved pending authentication edge cases and fixed 3 UI responsiveness issues.
• Deployed build v2.4 to the staging environment for verification.

2. Next Steps (Tomorrow's Agenda):
• Finalize automated QA test suites with QA squad.
• Execute performance profiling on bulk data queries.
• Conduct client preview walkthrough at 11:30 AM.

3. Blockers / Dependencies:
• None currently pending. All pipelines are operational.

Please review the attached notes or feel free to reply if any items require immediate sync.

Best regards,
{{SenderName}}
{{SenderRole}} | Nexus Enterprise Solutions`,
      'Product',
      'Leadership, Quality Assurance'
    );

    insertTemplate.run(
      'tpl-2',
      'Sprint Release & QA Sign-Off',
      'Engineering',
      'Draft a sprint release notification announcing staging/production deployment ready for QA validation.',
      '[Sprint Release Ready] Build {{Version}} Deployed for QA Sign-Off',
      `Hi QA and Product Teams,

We have successfully deployed the candidate build for Sprint cycle 42 to the Staging server.

Deployment Overview:
• Build Version: v2.4.0-rc3
• Environment: Staging (https://staging.internal.nexus.com)
• Key Inclusions: New interactive filter controls, high-speed export engine, and security patch updates.

Testing Priorities:
• Verify role-based permissions across admin and standard tiers.
• Validate scheduled email trigger accuracy.
• Confirm attachment size thresholds.

Kindly run your regression sweeps and provide sign-off by 12:00 PM tomorrow.

Warm regards,
{{SenderName}}`,
      'Quality Assurance',
      'Engineering, Leadership'
    );

    insertTemplate.run(
      'tpl-3',
      'Urgent Production Incident Alert',
      'Operations & Critical',
      'Draft an urgent incident notification regarding transient system latency, mitigation steps taken, and resolution ETA.',
      '[INCIDENT ADVISORY - P2] Transient Latency Observed on Primary API Gateway',
      `Attention Leadership & Ops Teams,

This is a proactive advisory regarding an operational incident detected today.

Incident Summary:
• Severity: P2 (Degraded Performance)
• Affected Service: Primary Outbound Mail & Sync Gateway
• Root Cause: Temporary connection pool exhaustion during peak scheduled sync window.

Actions Taken:
• Auto-scaling cluster nodes increased by 50%.
• Connection pooling timeouts adjusted to prevent thread locking.
• Traffic normalized; latency metrics returned to sub-120ms baseline.

Current Status: Monitoring closely. A comprehensive root-cause analysis (RCA) document will be circulated by end of week.

Regards,
{{SenderName}}`,
      'Leadership',
      'Operations, Engineering'
    );
  }

  // Pre-seed an initial sample sent and draft email so Outlook viewer is rich immediately
  const emailCount = db.prepare('SELECT COUNT(*) as count FROM emails').get();
  if (emailCount.count === 0) {
    const insertEmail = db.prepare(`
      INSERT INTO emails (id, user_id, subject, body, to_recipients, cc_recipients, attachments, status, scheduled_time, sent_at, outlook_message_id, sync_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertEmail.run(
      'msg-seed-1',
      'usr-althaf',
      '[EOD Update] Daily Sprint Progress & Backend API Handover',
      `Hi Team,\n\nHere is our daily evening report:\n\n- Completed Microsoft Graph API draft and send webhooks.\n- Integrated recipient checklist selector with instant TO & CC allocation.\n- Setup timer-based cron scheduler for scheduled email dispatches.\n\nTomorrow we will review final QA checks.\n\nBest regards,\nAlthaf Syed`,
      JSON.stringify([
        { name: 'Vikram Patel', email: 'vikram.p@nexusenterprise.com' },
        { name: 'Michael Chen', email: 'michael.c@nexusenterprise.com' }
      ]),
      JSON.stringify([
        { name: 'Rajesh Sharma', email: 'rajesh.s@nexusenterprise.com' },
        { name: 'Priya Nair', email: 'priya.n@nexusenterprise.com' },
        { name: 'Sarah Jenkins', email: 'sarah.j@nexusenterprise.com' }
      ]),
      '[]',
      'sent',
      null,
      new Date(Date.now() - 3600000 * 2).toISOString(),
      'AAMkAGUyZjQ4M2FiLTA2NGItNDg5NS04YmFmLTNmOWM4ODU5NzE0OQBGAAAAAAB',
      'synced'
    );

    insertEmail.run(
      'msg-seed-2',
      'usr-althaf',
      '[Draft] Q4 Infrastructure Optimization & Cost Review',
      `Dear Sarah & Rajesh,\n\nI have drafted the cost review for our Q4 cloud instances. Preliminary findings show a 24% reduction in idle staging resources.\n\nPlease review when convenient.\n\nRegards,\nAlthaf`,
      JSON.stringify([
        { name: 'Sarah Jenkins', email: 'sarah.j@nexusenterprise.com' }
      ]),
      JSON.stringify([
        { name: 'Rajesh Sharma', email: 'rajesh.s@nexusenterprise.com' }
      ]),
      '[]',
      'draft',
      null,
      null,
      'AAMkAGUyZjQ4M2FiLTA2NGItNDg5NS04YmFmLTNmOWM4ODU5NzE1MEBGAAAAAAC',
      'synced'
    );
  }
}

initDatabase();

module.exports = db;
