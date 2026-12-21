const db = require('../database');
const inboxTaskSyncService = require('./inboxTaskSyncService');

/**
 * AI Email Assistant Service
 * Provides advanced Natural Language processing to turn casual, brief notes
 * into polished, executive-ready emails with auto-subject, body, tone styling,
 * attachment recognition, and smart recipient matching from the company directory.
 */
class AIService {
  splitSpokenList(rawSegment) {
    if (!rawSegment) return [];
    let text = String(rawSegment)
      .replace(/\r\n/g, '\n')
      .replace(/\b(?:and\s+also|and\s+then|after\s+that|secondly|thirdly|finally|next\s+one)\b/gi, '|')
      .replace(/;\s*/g, '|')
      .replace(/\n+/g, '|');

    text = text.replace(/\.(?=\s|$)/g, '|');
    text = text.replace(/,\s*(?:and\s+)?/gi, '|');

    const roughParts = text.split('|').map(p => p.trim()).filter(Boolean);
    const refinedParts = [];

    for (const part of roughParts) {
      let clean = part
        .replace(/^(?:so\s+|okay\s+|well\s+|basically\s+|actually\s+|today\s+)/i, '')
        .replace(/^(?:under\s+(?:this\s+)?(?:planned|completed|pending|next\s*day)\s*(?:tasks?)?\s*[:,-]?\s*)/i, '')
        .replace(/^(?:planned\s*(?:tasks?)?|completed\s*(?:tasks?)?|pending\s*(?:tasks?|work)?|next\s*day\s*(?:plan|tasks?)?|challenges?|blockers?)\s*[:,-]\s*/i, '')
        .replace(/^(?:in\s+nexora(?:\s+project)?\s*[:,-]?\s*)/i, '')
        .replace(/^(?:i\s+(?:have\s+done|have\s+worked\s+on|have\s+completed|have\s+planned|have|had|did|worked\s+on|completed|finished|planned|was\s+working\s+on|will\s+work\s+on|will\s+do|am\s+going\s+to)\s+)/i, '')
        .replace(/^(?:we\s+(?:have|had|did|worked\s+on|completed|planned)\s+)/i, '')
        .replace(/^(?:my\s+(?:planned|completed|pending)\s*tasks?\s*(?:is|are|was|were)\s+)/i, '')
        .replace(/^(?:that\s+i\s+(?:did|completed|worked\s+on)\s+)/i, '')
        .replace(/^(?:is|are|was|were)\s+/i, '')
        .replace(/^[\d+.)\-•*\s]+/, '')
        .trim();

      if (!clean) continue;
      const low = clean.toLowerCase();
      if (/^(?:none|nothing|no|nil|na|n\/a|no\s+blockers?|no\s+challenges?|no\s+pending(?:\s+tasks?)?|nothing\s+pending|nothing\s+else)$/.test(low)) {
        continue;
      }

      const andMatch = clean.match(/^(.{12,}?)\s+and\s+(.{12,})$/i);
      if (andMatch && !/\b(?:ui\s+and\s+ux|html\s+and\s+css|get\s+and\s+post|mobile\s+and\s+desktop|search\s+and\s+filter)\b/i.test(clean)) {
        refinedParts.push(andMatch[1].trim(), andMatch[2].trim());
      } else {
        refinedParts.push(clean);
      }
    }

    return refinedParts
      .map(item => item.charAt(0).toUpperCase() + item.slice(1))
      .filter((item, idx, arr) => item.length > 2 && arr.indexOf(item) === idx);
  }

  buildNexoraModulesAndTasks(items = [], mode = 'planned', fallbackSeeds = []) {
    const rawList = items.filter(Boolean);
    const seedList = fallbackSeeds.filter(Boolean);
    const list = rawList.length > 0 ? rawList : seedList;
    if (list.length === 0) return { topics: [], tasks: [] };

    const cleanCore = (str) =>
      str
        .replace(/\b(?:in\s+)?nexora(?:\s+project|\s+company)?\b/gi, '')
        .replace(/^(?:today\s+|i\s+have\s+|i\s+|we\s+have\s+|we\s+)/i, '')
        .replace(/^(?:completed|finished|implemented|built|created|developed|integrated|fixed|tested|designed|worked\s+on|work\s+on\s+and\s+implement|updated|reviewed|planned\s+to)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();

    const lowerPreserveAcronym = (str) => {
      if (!str) return '';
      if (/^[A-Z]{2,}/.test(str)) return str;
      return str.charAt(0).toLowerCase() + str.slice(1);
    };

    const formatTopicPoint = (str, targetMode) => {
      const bare = cleanCore(str) || str.trim();
      const cap = bare.charAt(0).toUpperCase() + bare.slice(1);
      const lowerSafe = lowerPreserveAcronym(cap);
      const wordCount = bare.split(/\s+/).filter(Boolean).length;

      if (targetMode === 'completed') {
        return wordCount < 5
          ? `Completed ${lowerSafe} layout and component integration`
          : `Completed ${lowerSafe} implementation cleanly`;
      }
      if (targetMode === 'nextday') {
        return wordCount < 5
          ? `Follow-up enhancements and UI polish for ${lowerSafe}`
          : `Follow-up updates and testing for ${lowerSafe}`;
      }
      return wordCount < 5
        ? `${cap} module structure and UI setup`
        : cap;
    };

    const formatTaskPoint = (str, targetMode) => {
      const bare = cleanCore(str) || str.trim();
      const lowBare = lowerPreserveAcronym(bare);
      const wordCount = bare.split(/\s+/).filter(Boolean).length;

      if (targetMode === 'planned') {
        return wordCount < 5
          ? `Design and implement interactive ${lowBare} components`
          : `Design, structure, and implement ${lowBare}`;
      }
      if (targetMode === 'nextday') {
        return wordCount < 5
          ? `Refine, test, and validate ${lowBare} workflows`
          : `Extend, test, and refine ${lowBare}`;
      }
      return wordCount < 5
        ? `Built, tested, and verified ${lowBare} functionality`
        : `Delivered and verified ${lowBare}`;
    };

    const topics = rawList.length > 0 ? rawList.map(item => formatTopicPoint(item, mode)) : [];
    const tasks = rawList.length > 0 ? rawList.map(item => formatTaskPoint(item, mode)) : [];

    const anchor = cleanCore(list[0]) || 'active module';
    const anchorLow = lowerPreserveAcronym(anchor);
    const secondary = cleanCore(list[Math.min(1, list.length - 1)]) || anchor;
    const secondaryLow = lowerPreserveAcronym(secondary);

    const plannedTopicPool = [
      `${anchor.charAt(0).toUpperCase() + anchor.slice(1)} – UI structure & component hierarchy`,
      `${secondary.charAt(0).toUpperCase() + secondary.slice(1)} – Data flow & API binding`,
      'Client state handling & loading indicators',
      'Input validation & error handling rules',
      'Responsive layout & cross-screen alignment'
    ];
    const plannedTaskPool = [
      `Build modular UI components and layout for ${anchorLow}`,
      `Connect API payloads and state updates for ${secondaryLow}`,
      'Configure loading states, empty views, and error fallbacks',
      'Implement validation rules and test interactive edge cases',
      'Verify mobile and desktop responsiveness across views'
    ];

    const completedTopicPool = [
      `Finalized ${anchorLow} layout and component structure`,
      `Completed ${secondaryLow} API connection and state updates`,
      'Stabilized loading states and dynamic content rendering',
      'Resolved validation edge cases and UI alignment issues',
      'Verified clean build and tested active user flows'
    ];
    const completedTaskPool = [
      `Developed and styled functional screens for ${anchorLow}`,
      `Integrated backend responses cleanly for ${secondaryLow}`,
      'Fixed spacing, alignment, and responsive CSS issues',
      'Tested user inputs and confirmed zero console errors',
      'Reviewed updated files and staged daily progress'
    ];

    const nextDayTopicPool = [
      `Optimization & UI polish for ${anchorLow}`,
      `Extended API testing & edge cases for ${secondaryLow}`,
      'Cross-browser layout & mobile responsiveness review',
      'Integration alignment with dependent screens',
      'Code cleanup & staging verification checklist'
    ];
    const nextDayTaskPool = [
      `Refine interactive behavior and edge-case handling for ${anchorLow}`,
      `Validate error boundaries and API retries for ${secondaryLow}`,
      'Perform end-to-end regression testing on updated workflows',
      'Verify UI consistency across light/dark and mobile viewports',
      'Finalize clean commits and prepare status summary for review'
    ];

    const tPool = mode === 'completed' ? completedTopicPool : mode === 'nextday' ? nextDayTopicPool : plannedTopicPool;
    const kPool = mode === 'completed' ? completedTaskPool : mode === 'nextday' ? nextDayTaskPool : plannedTaskPool;

    let idx = 0;
    while (topics.length < 5 && idx < tPool.length) {
      if (!topics.includes(tPool[idx])) topics.push(tPool[idx]);
      idx++;
    }
    idx = 0;
    while (tasks.length < 5 && idx < kPool.length) {
      if (!tasks.includes(kPool[idx])) tasks.push(kPool[idx]);
      idx++;
    }

    return { topics, tasks };
  }

  parseSpokenEODUpdate(spokenText, existingSchedule = null) {
    const raw = (spokenText || '').trim();
    const now = new Date();
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dow = now.getDay() || 1;
    const brand = 'Nexora';

    if (existingSchedule) {
      const isAddPlanned = /^(?:add|append|include)\s+(?:to\s+)?planned(?:\s+tasks?)?[:\s\-]+(.+)$/i.exec(raw);
      const isAddCompleted = /^(?:add|append|include)\s+(?:to\s+)?completed(?:\s+tasks?)?[:\s\-]+(.+)$/i.exec(raw);
      const isSetPending = /^(?:add|update|set)\s+(?:to\s+)?pending(?:\s+tasks?)?[:\s\-]+(.+)$/i.exec(raw);
      const isSetNextDay = /^(?:add|update|set)\s+(?:to\s+)?(?:next\s+day|tomorrow)(?:\s+plan|\s+tasks?)?[:\s\-]+(.+)$/i.exec(raw);
      const isSetChallenge = /^(?:add|update|set)\s+(?:to\s+)?(?:challenge|challenges|blocker|blockers)[:\s\-]+(.+)$/i.exec(raw);
      const isSetTech = /^(?:set|change|update)\s+technology(?:\s+to)?[:\s\-]+(.+)$/i.exec(raw);

      if (isAddPlanned || isAddCompleted || isSetPending || isSetNextDay || isSetChallenge || isSetTech) {
        const updated = JSON.parse(JSON.stringify(existingSchedule));
        updated.topicCategory = brand;
        updated.nextDayTopicCategory = brand;
        if (isSetTech) updated.technology = isSetTech[1].trim();
        if (isAddPlanned) {
          const built = this.buildNexoraModulesAndTasks(this.splitSpokenList(isAddPlanned[1]), 'planned');
          updated.plannedToday.topics = [...(updated.plannedToday.topics || []), ...built.topics];
          updated.plannedToday.tasks = [...(updated.plannedToday.tasks || []), ...built.tasks];
          updated.plannedToday.react = updated.plannedToday.topics;
        }
        if (isAddCompleted) {
          const built = this.buildNexoraModulesAndTasks(this.splitSpokenList(isAddCompleted[1]), 'completed');
          updated.completedToday.topics = [...(updated.completedToday.topics || []), ...built.topics];
          updated.completedToday.tasks = [...(updated.completedToday.tasks || []), ...built.tasks];
          updated.completedToday.react = updated.completedToday.topics;
        }
        if (isSetPending) {
          const items = this.splitSpokenList(isSetPending[1]);
          updated.pending = items.length > 0 ? items : 'N/A';
        }
        if (isSetNextDay) {
          const items = this.splitSpokenList(isSetNextDay[1]);
          if (items.length === 0) {
            updated.plannedNextDay = { isNA: true, topicCategory: brand, topics: [], tasks: [], react: [] };
          } else {
            const built = this.buildNexoraModulesAndTasks(items, 'planned');
            updated.plannedNextDay = { isNA: false, nextDayName: dayNames[(dow + 1) % 7], topicCategory: brand, topics: built.topics, tasks: built.tasks, react: built.topics };
          }
        }
        if (isSetChallenge) {
          const items = this.splitSpokenList(isSetChallenge[1]);
          updated.challenges = items.length > 0 ? items : 'N/A';
        }
        return updated;
      }
    }

    const markerRegex = /\b(planned\s+tasks?\s*(?:for\s+)?(?:next\s+day|tomorrow)|next\s+day(?:\s+planned)?(?:\s+tasks?|\s+plan)?|tomorrow(?:'s)?(?:\s+planned)?(?:\s+tasks?|\s+plan)?(?:\s+i\s+will(?:\s+work\s+on)?)?|for\s+tomorrow|under\s+(?:this\s+)?planned\s+tasks?|planned\s+tasks?(?:\s+for\s+today|\s+today)?|today(?:'s)?\s+plan|under\s+(?:this\s+)?completed\s+tasks?|completed\s+tasks?(?:\s+for\s+today|\s+today)?|what\s+i\s+(?:did|completed)|today\s+i\s+(?:completed|finished|did)|pending\s+tasks?|pending\s+work|remaining\s+tasks?|challenges?(?:\s*(?:or|\/)\s*blockers?)?|blockers?(?:\s+if\s+any)?|issues?\s+faced)\b\s*[:,\-]?\s*/gi;
    const markers = [];
    let m;
    while ((m = markerRegex.exec(raw)) !== null) {
      const label = m[1].toLowerCase();
      let section = 'completed';
      if (label.includes('next day') || label.includes('tomorrow')) section = 'nextDay';
      else if (label.includes('planned') || label.includes('plan')) section = 'planned';
      else if (label.includes('pending') || label.includes('remaining')) section = 'pending';
      else if (label.includes('challenge') || label.includes('blocker') || label.includes('issue')) section = 'challenges';
      markers.push({ section, start: m.index, contentStart: m.index + m[0].length });
    }

    const buckets = { planned: '', completed: '', pending: '', nextDay: '', challenges: '' };
    if (markers.length > 0) {
      const preamble = raw.substring(0, markers[0].start).trim();
      if (preamble && preamble.length > 12 && !/^(?:hi|hello|today\s+i\s+worked\s+on\s+nexora(?:\s+project)?\.?)$/i.test(preamble)) {
        buckets.completed += (buckets.completed ? '. ' : '') + preamble;
      }
      for (let i = 0; i < markers.length; i++) {
        const curr = markers[i];
        const nextStart = i + 1 < markers.length ? markers[i + 1].start : raw.length;
        const chunk = raw.substring(curr.contentStart, nextStart).trim();
        if (chunk) buckets[curr.section] += (buckets[curr.section] ? '\n' : '') + chunk;
      }
    } else {
      const sentences = raw.split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean);
      for (const s of sentences) {
        const low = s.toLowerCase();
        if (/\b(?:tomorrow|next\s+day|will\s+work\s+on)\b/.test(low)) buckets.nextDay += (buckets.nextDay ? '. ' : '') + s;
        else if (/\b(?:pending|remaining|left\s+to\s+do|not\s+yet)\b/.test(low)) buckets.pending += (buckets.pending ? '. ' : '') + s;
        else if (/\b(?:blocker|challenge|stuck|waiting\s+for|issue\s+with)\b/.test(low)) buckets.challenges += (buckets.challenges ? '. ' : '') + s;
        else if (/\b(?:planned|assigned|supposed\s+to)\b/.test(low)) buckets.planned += (buckets.planned ? '. ' : '') + s;
        else buckets.completed += (buckets.completed ? '. ' : '') + s;
      }
    }

    let plannedItems = this.splitSpokenList(buckets.planned);
    let completedItems = this.splitSpokenList(buckets.completed);
    const pendingItems = this.splitSpokenList(buckets.pending);
    const nextDayItems = this.splitSpokenList(buckets.nextDay);
    const challengeItems = this.splitSpokenList(buckets.challenges);

    if (plannedItems.length === 0 && completedItems.length > 0) plannedItems = [...completedItems];
    if (completedItems.length === 0 && plannedItems.length > 0) completedItems = [...plannedItems];
    if (plannedItems.length === 0 && completedItems.length === 0) return null;

    const plannedBuilt = this.buildNexoraModulesAndTasks(plannedItems, 'planned');
    const completedBuilt = this.buildNexoraModulesAndTasks(completedItems, 'completed');
    const explicitNextDayNone = /\b(?:no\s+next\s+day|next\s+day\s+(?:none|n\/a|na|nothing)|nothing\s+(?:for\s+)?tomorrow)\b/i.test(raw);
    const nextDaySeeds = [...(pendingItems.length > 0 ? pendingItems : []), ...plannedItems, ...completedItems];
    const nextDayBuilt = explicitNextDayNone
      ? { topics: [], tasks: [] }
      : this.buildNexoraModulesAndTasks(nextDayItems, 'nextday', nextDaySeeds);
    const isNextDayNA = explicitNextDayNone || nextDayBuilt.topics.length === 0;

    return {
      technology: 'Web Development',
      projectName: brand,
      dayNumber: dow,
      dayName: dayNames[dow] || 'Today',
      topicCategory: brand,
      nextDayTopicCategory: brand,
      plannedToday: { topics: plannedBuilt.topics, tasks: plannedBuilt.tasks, react: plannedBuilt.topics },
      completedToday: { topics: completedBuilt.topics, tasks: completedBuilt.tasks, react: completedBuilt.topics },
      pending: pendingItems.length > 0 ? pendingItems : 'N/A',
      plannedNextDay: isNextDayNA
        ? { isNA: true, nextDayName: null, topicCategory: brand, topics: [], tasks: [], react: [] }
        : { isNA: false, nextDayName: dayNames[(dow + 1) % 7], topicCategory: brand, topics: nextDayBuilt.topics, tasks: nextDayBuilt.tasks, react: nextDayBuilt.topics },
      challenges: challengeItems.length > 0 ? challengeItems : 'N/A'
    };
  }

  /**
   * Generates a complete email draft based on a prompt and context.
   */
  async generateEmail({ prompt, userId, tone = 'professional', attachments = [], existingSchedule = null }) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) || {
      name: 'Syed Mahammad Althaf',
      role: 'Associate software Engineer',
      department: 'Web Development',
      email: 'althaf.syed@nybinfotech.com'
    };

    const allContacts = db.prepare('SELECT * FROM contacts').all();
    const lower = (prompt || '').toLowerCase();
    const isLeave = (lower.includes('leave') || lower.includes('vacation') || lower.includes('sick') || lower.includes('casual') || lower.includes('pto') || lower.includes('half day')) && !lower.includes('planned task') && !lower.includes('completed task');
    const isPastedCurriculum = (lower.includes('topics covered') || lower.includes('syllabus') || lower.includes('day 1') || lower.includes('day 2')) && (lower.includes('assigned') || lower.includes('assignment'));
    const isProjectOrQA = !lower.includes('planned task') && !lower.includes('completed task') && !lower.includes('nexora') && !lower.includes('eod') && (lower.includes('project recommendation') || lower.includes('proposal') || lower.includes('sprint release') || lower.includes('qa sign-off') || lower.includes('regression'));

    if (isPastedCurriculum) {
      try {
        inboxTaskSyncService.parseWeeklyEmailContent(prompt, 'Pasted in Main Prompt');
      } catch (e) {
        console.warn('Error parsing pasted curriculum in prompt:', e);
      }
    }

    const isEOD = !isLeave && !isProjectOrQA && (
      isPastedCurriculum ||
      lower.includes('nexora') ||
      lower.includes('planned') ||
      lower.includes('completed') ||
      lower.includes('pending') ||
      lower.includes('blocker') ||
      lower.includes('challenge') ||
      lower.includes('today i') ||
      lower.includes('worked on') ||
      lower.includes('finished') ||
      lower.includes('built') ||
      lower.includes('created') ||
      lower.includes('fixed') ||
      lower.includes('integrated') ||
      lower.includes('eod') ||
      lower.includes('evening') ||
      lower.includes('task summary') ||
      lower.includes('daily') ||
      lower.includes('task') ||
      lower.includes('tomorrow')
    );

    // 1. Smart Recipient Matching from Directory based on Prompt Analysis
    const suggestedRecipients = this.detectSuggestedRecipients(isEOD ? `${prompt} eod` : prompt, allContacts);

    // 2. Generate Context-Aware Subject Line
    const subject = this.generateSubject(isEOD ? `${prompt} eod` : prompt, tone, user);

    // 3. Generate Polished Email Body & HTML Table
    let schedule = null;
    if (isEOD) {
      const parsedSpoken = !isPastedCurriculum ? this.parseSpokenEODUpdate(prompt, existingSchedule) : null;
      schedule = parsedSpoken || inboxTaskSyncService.getTodaySchedule();
      schedule.topicCategory = 'Nexora';
      schedule.nextDayTopicCategory = 'Nexora';
    }
    const body = isEOD ? inboxTaskSyncService.generateTextFormat(schedule, user) : this.generateBody(prompt, user, tone, attachments);
    const htmlBody = isEOD ? inboxTaskSyncService.generateHtmlTable(schedule) : null;

    // 4. Summarize AI rationale for UI feedback
    const reasoning = isEOD 
      ? `Generated standardized Nexora Daily EOD Task Table (1. Nexora & 2.Tasks) from your input. Auto-addressed to Senior Leads Prasanna Gunji and Nafisa Khanam Pathan.`
      : this.generateReasoning(prompt, suggestedRecipients, tone);

    return {
      subject,
      body,
      htmlBody,
      isEODTable: Boolean(isEOD),
      scheduleData: schedule,
      suggestedTo: suggestedRecipients.to,
      suggestedCc: suggestedRecipients.cc,
      detectedTone: tone,
      reasoning,
      attachmentsNoted: attachments.map(a => a.original_name)
    };
  }

  /**
   * Refines an existing draft according to conversational instructions.
   */
  async refineEmail({ currentDraft, instruction, userId }) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) || {
      name: 'Team Member',
      role: 'Project Lead'
    };

    let updatedSubject = currentDraft.subject;
    let updatedBody = currentDraft.body;
    let explanation = 'Draft updated based on your request.';

    const lower = instruction.toLowerCase();

    // Case 1: Make shorter / more concise
    if (lower.includes('shorter') || lower.includes('concise') || lower.includes('brief') || lower.includes('bullet')) {
      updatedBody = this.condenseBody(currentDraft.body);
      explanation = 'Condensed draft into punchy bullet points and removed extra verbiage.';
    }
    // Case 2: Make more formal / executive
    else if (lower.includes('formal') || lower.includes('executive') || lower.includes('professional') || lower.includes('management')) {
      updatedBody = this.elevateToneToExecutive(currentDraft.body, user);
      if (!updatedSubject.toLowerCase().includes('executive') && !updatedSubject.toLowerCase().includes('brief')) {
        updatedSubject = updatedSubject.replace('[Daily EOD Update]', '[Executive Briefing]').replace('[EOD Update]', '[Executive Summary]');
      }
      explanation = 'Elevated tone to executive standard, refined sign-off and structured business outcomes.';
    }
    // Case 3: Make friendly / casual
    else if (lower.includes('friendly') || lower.includes('casual') || lower.includes('warm')) {
      updatedBody = this.softenTone(currentDraft.body, user);
      explanation = 'Adjusted tone to be warm, approachable, and collaborative.';
    }
    // Case 4: Add specific content / reminders / notes
    else {
      updatedBody = this.appendCustomContent(currentDraft.body, instruction, user);
      explanation = `Incorporated the requested update: "${instruction}" into the draft.`;
    }

    // Check if prompt wants to modify the subject
    if (lower.includes('subject:') || lower.includes('change subject to')) {
      const match = instruction.match(/(?:subject:\s*|change subject to\s*)(.+)/i);
      if (match && match[1]) {
        updatedSubject = match[1].trim().replace(/^["']|["']$/g, '');
      }
    }

    return {
      subject: updatedSubject,
      body: updatedBody,
      explanation
    };
  }

  /**
   * Detects relevant contacts from the prompt text to recommend for TO and CC.
   */
  detectSuggestedRecipients(prompt, contacts) {
    const lower = prompt.toLowerCase();
    const to = [];
    const cc = [];

    // Specific Scenario 0: Daily Evening EOD Task Summary (NYBinfotech Leads: Prasanna Gunji & Nafisa Khanam Pathan)
    if (lower.includes('eod') || lower.includes('evening') || lower.includes('task summary') || lower.includes('daily') || lower.includes('react') || lower.includes('web development')) {
      const prasanna = contacts.find(c => c.name.toLowerCase().includes('prasanna') || c.email.includes('prasanna'));
      const nafisa = contacts.find(c => c.name.toLowerCase().includes('nafisa') || c.email.includes('nafisa'));
      const qa = contacts.find(c => c.department === 'Quality Assurance' || c.name === 'Priya Nair');
      const director = contacts.find(c => c.department === 'Leadership' || c.name === 'Rajesh Sharma');

      if (prasanna) to.push(prasanna);
      if (nafisa) to.push(nafisa);
      if (qa) cc.push(qa);
      if (director) cc.push(director);

      const unique = (arr) => arr.filter((c, i, a) => c && a.findIndex(x => x.id === c.id) === i);
      return { to: unique(to), cc: unique(cc) };
    }

    // Specific Scenario 1: Leave Application / Status
    if (lower.includes('leave') || lower.includes('vacation') || lower.includes('sick') || lower.includes('casual') || lower.includes('pto') || lower.includes('off')) {
      const nafisa = contacts.find(c => c.name.toLowerCase().includes('nafisa') || c.email.includes('nafisa'));
      const hr = contacts.find(c => c.department === 'People & HR' || c.name === 'Fatima Zahra');
      const director = contacts.find(c => c.department === 'Leadership' || c.name === 'Rajesh Sharma');

      if (nafisa) to.push(nafisa);
      if (hr) to.push(hr);
      if (director) cc.push(director);

      const unique = (arr) => arr.filter((c, i, a) => c && a.findIndex(x => x.id === c.id) === i);
      return { to: unique(to), cc: unique(cc) };
    }

    // Specific Scenario 2: Project Recommendation / Architecture
    if (lower.includes('project recommendation') || lower.includes('recommendation') || lower.includes('proposal') || lower.includes('architecture proposal')) {
      const clientDir = contacts.find(c => c.department === 'Client Services' || c.name === 'David Miller');
      const prodMgr = contacts.find(c => c.department === 'Product' || c.name === 'Vikram Patel');
      const director = contacts.find(c => c.department === 'Leadership' || c.name === 'Rajesh Sharma');
      const exec = contacts.find(c => c.name === 'Marcus Vance' || c.department === 'Leadership');
      const ops = contacts.find(c => c.name === 'Sarah Jenkins');

      if (prodMgr) to.push(prodMgr);
      if (clientDir) to.push(clientDir);
      if (director) cc.push(director);
      if (ops) cc.push(ops);
      if (exec) cc.push(exec);

      return { to, cc };
    }

    // Specific Scenario 3: QA & Sprint Sign-Off
    if (lower.includes('qa') || lower.includes('test') || lower.includes('sign-off') || lower.includes('release') || lower.includes('staging')) {
      const qa1 = contacts.find(c => c.name === 'Priya Nair' || c.department === 'Quality Assurance');
      const qa2 = contacts.find(c => c.name === 'Sneha Reddy');
      const eng1 = contacts.find(c => c.name === 'Michael Chen');
      const eng2 = contacts.find(c => c.name === 'Kevin Brooks');

      if (qa1) to.push(qa1);
      if (qa2) to.push(qa2);
      if (eng1) cc.push(eng1);
      if (eng2) cc.push(eng2);

      return { to, cc };
    }

    // Standard detection by matching names, roles, departments
    for (const c of contacts) {
      const nameFirst = c.name.split(' ')[0].toLowerCase();
      const nameFull = c.name.toLowerCase();
      const dept = c.department.toLowerCase();
      const role = c.role.toLowerCase();

      const mentionsCC = lower.includes(`cc ${nameFirst}`) || 
                         lower.includes(`cc ${nameFull}`) || 
                         (lower.includes('cc') && (lower.includes(dept) || lower.includes(role)));

      const mentionsGeneral = lower.includes(nameFirst) || lower.includes(nameFull) || lower.includes(dept);

      if (mentionsCC) {
        if (!cc.some(x => x.id === c.id)) cc.push(c);
      } else if (mentionsGeneral) {
        if (!to.some(x => x.id === c.id)) to.push(c);
      }
    }

    // Default Fallback: Daily Evening EOD Group (Prasanna Gunji & Nafisa Khanam Pathan)
    if (to.length === 0) {
      const p = contacts.find(c => c.email.includes('prasanna')) || contacts[0];
      const n = contacts.find(c => c.email.includes('nafisa')) || contacts[1];
      to.push(p);
      to.push(n);
    }
    if (cc.length === 0) {
      cc.push(contacts[0]);
      cc.push(contacts[1]);
    }

    const unique = (arr) => arr.filter((c, i, a) => c && a.findIndex(x => x.id === c.id) === i);
    return { to: unique(to), cc: unique(cc) };
  }

  generateSubject(prompt, tone, user) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const todayStr = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const lower = prompt.toLowerCase();

    // 1. Daily EOD Task Summary / Status Report
    if (lower.includes('eod') || lower.includes('evening') || lower.includes('daily') || lower.includes('task summary') || lower.includes('react') || lower.includes('status report')) {
      return `Daily Status Report [${dd}-${mm}-${yyyy}]`;
    }

    // 2. Leave Application
    if (lower.includes('leave') || lower.includes('vacation') || lower.includes('sick') || lower.includes('casual') || lower.includes('pto') || lower.includes('off')) {
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      const tomDD = String(tomorrow.getDate()).padStart(2, '0');
      const tomMM = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const tomYYYY = tomorrow.getFullYear();
      const dateTag = lower.includes('tomorrow') ? `${tomDD}-${tomMM}-${tomYYYY}` : `${dd}-${mm}-${yyyy}`;
      return `Leave Request [${dateTag}] - ${user?.name || 'Syed Mahammad Althaf'}`;
    }

    // 3. Project Recommendation
    if (lower.includes('project recommendation') || lower.includes('recommendation') || lower.includes('proposal')) {
      return `[Project Recommendation] Architectural Proposal & Delivery Plan - Q4`;
    }

    // 4. Incident Advisory
    if (lower.includes('incident') || lower.includes('urgent') || lower.includes('alert') || lower.includes('down')) {
      return `[URGENT INCIDENT] Service Advisory & Mitigation Updates`;
    }

    // Generic Clean Subject
    let cleanPrompt = prompt.split(/[.\n]/)[0].replace(/^(please|draft|send|create|write|need to)\s+/i, '').trim();
    if (cleanPrompt.length > 60) {
      const words = cleanPrompt.split(' ');
      cleanPrompt = '';
      for (const w of words) {
        if ((cleanPrompt + ' ' + w).length <= 55) {
          cleanPrompt += (cleanPrompt ? ' ' : '') + w;
        } else break;
      }
    }
    const cap = cleanPrompt.charAt(0).toUpperCase() + cleanPrompt.slice(1);
    return `${cap} - ${todayStr}`;
  }

  generateBody(prompt, user, tone, attachments) {
    const lower = prompt.toLowerCase();
    const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    let attachmentText = '';
    if (attachments && attachments.length > 0) {
      const fileNames = attachments.map(a => `• ${a.original_name}`).join('\n');
      attachmentText = `\n\nAttached Files:\n${fileNames}`;
    }

    // 1. Scenario: Leave Application
    if (lower.includes('leave') || lower.includes('vacation') || lower.includes('sick') || lower.includes('casual') || lower.includes('pto') || lower.includes('off')) {
      const now = new Date();
      const tomorrow = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      const tomDD = String(tomorrow.getDate()).padStart(2, '0');
      const tomMM = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const tomYYYY = tomorrow.getFullYear();
      const tomorrowDateStr = `${tomDD}-${tomMM}-${tomYYYY}`;

      // Extract specific reason from user prompt
      let reason = 'personal issue';
      if (lower.includes('fever') || lower.includes('cold') || lower.includes('headache') || lower.includes('sick') || lower.includes('health') || lower.includes('medical') || lower.includes('not feeling well') || lower.includes('doctor')) {
        reason = lower.includes('fever') ? 'fever' : 'health issue';
      } else if (lower.includes('family') || lower.includes('function') || lower.includes('marriage') || lower.includes('wedding')) {
        reason = 'family commitments';
      } else if (lower.includes('urgent') || lower.includes('emergency')) {
        reason = 'urgent personal work';
      } else if (lower.includes('personal')) {
        reason = 'personal matters';
      } else {
        const reasonMatch = prompt.match(/(?:due to|because of|regarding|for)\s+([a-zA-Z\s]+?)(?:\.|$|,|please)/i);
        if (reasonMatch && reasonMatch[1] && reasonMatch[1].trim().length > 2 && !reasonMatch[1].toLowerCase().includes('tomorrow') && !reasonMatch[1].toLowerCase().includes('leave')) {
          reason = reasonMatch[1].trim();
        }
      }

      // Check duration
      const isTomorrow = lower.includes('tomorrow') || !prompt.match(/\d+\s*(?:days?|weeks?)/i);
      let durationPhrase = 'for tomorrow';
      let grantPhrase = 'Please grant me leave for one day.';

      const durationMatch = prompt.match(/(\d+)\s*(?:business days?|days?)/i);
      if (durationMatch) {
        const count = parseInt(durationMatch[1], 10);
        if (count > 1) {
          durationPhrase = `for ${count} days`;
          if (lower.includes('next week') || lower.includes('monday')) {
            durationPhrase += ' starting next week';
          }
          grantPhrase = `Please grant me leave for ${count} days.`;
        }
      }

      const timeFrame = isTomorrow ? `for tomorrow (${tomorrowDateStr})` : durationPhrase;

      return `Hi Nafisa Khanam Pathan mam,

Good morning,

I am writing to request leave ${timeFrame} due to ${reason}.

${grantPhrase}

Thank you.`;
    }

    // 2. Scenario: Project Recommendation
    if (lower.includes('project recommendation') || lower.includes('recommendation') || lower.includes('proposal')) {
      if (tone === 'concise') {
        return `Hi Team,

Following up on our recent reviews, here is my project recommendation:

• Objective: Upgrade system architecture and optimize key delivery pipelines.
• Scope: Core service optimizations, staging regression tests, and latency reduction.
• Next Steps: Open for review and alignment on execution timelines.${attachmentText}

Best,
${user.name}`;
      }

      return `Dear Project Stakeholders & Leadership,

I would like to formally submit the following project recommendation for your consideration:

1. Overview & Objective:
Based on our current roadmap and platform evaluations, I propose architectural enhancements and workflow optimizations to increase stability, minimize response latency, and support upcoming deliverables.

2. Planned Execution:
• Phase 1: Core service and configuration optimizations.
• Phase 2: Quality verification and staged deployment.
• Phase 3: Post-launch monitoring and performance review.

3. Next Steps:
Kindly review this recommendation. I am available at your convenience to discuss questions and align on scheduling.${attachmentText}

Sincerely,
${user.name}
${user.role}`;
    }

    // 3. Scenario: Daily EOD / Status Update
    if (lower.includes('eod') || lower.includes('evening') || lower.includes('status') || lower.includes('daily update') || lower.includes('today')) {
      const lines = prompt.split(/[\n,;.]/).map(l => l.trim()).filter(l => l.length > 3);
      const accomplishments = [];
      const nextSteps = [];

      for (const line of lines) {
        const low = line.toLowerCase();
        if (low.includes('tomorrow') || low.includes('next') || low.includes('will') || low.includes('plan')) {
          nextSteps.push(this.formatBullet(line));
        } else if (!low.includes('cc') && !low.includes('send') && !low.includes('draft') && !low.includes('eod')) {
          accomplishments.push(this.formatBullet(line));
        }
      }

      if (accomplishments.length === 0) accomplishments.push('Completed scheduled development deliverables and reviewed staging builds.');
      if (nextSteps.length === 0) nextSteps.push('Continue execution on sprint backlog and coordinate with team.');

      if (tone === 'concise') {
        return `Hi Team,

EOD Update for today:

Accomplished:
${accomplishments.map(a => `• ${a}`).join('\n')}

Tomorrow:
${nextSteps.map(s => `• ${s}`).join('\n')}${attachmentText}

Thanks,
${user.name}`;
      }

      return `Hi Team,

Please find the summary of today's progress and tomorrow's upcoming priorities:

Completed Today:
${accomplishments.map(a => `• ${a}`).join('\n')}

Planned for Tomorrow:
${nextSteps.map(s => `• ${s}`).join('\n')}${attachmentText}

Please let me know if you have any questions or require further details.

Best regards,
${user.name}
${user.role}`;
    }

    // 4. Scenario: General / Custom Prompt
    // Cleanly transforms user's rough prompt into a professional, cohesive email
    const sentences = prompt.split(/[.\n]/).map(s => s.trim()).filter(Boolean);
    const mainBody = sentences.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('. ');

    if (tone === 'concise') {
      return `Hi Team,

${mainBody}.${attachmentText}

Please let me know if you have any questions.

Thanks,
${user.name}`;
    }

    return `Dear Team,

I hope you are doing well.

${mainBody}.${attachmentText}

Please review and feel free to reach out if you need any additional information.

Best regards,
${user.name}
${user.role}`;
  }

  formatBullet(str) {
    let clean = str.replace(/^(completed|worked on|done with|fixed|resolved|draft|sending|cc to|cc)\s+/i, '');
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);
    return clean;
  }

  condenseBody(body) {
    return body
      .replace(/I hope you're having a productive day\./gi, '')
      .replace(/Please feel free to reach out if you have any questions or require additional details\./gi, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  elevateToneToExecutive(body, user) {
    return `Dear Executive Leadership,

Please find below the operational and development status summary for your review:

${body.replace(/^Hi Team,/i, '').replace(/^Dear Team,/i, '').trim()}

Sincerely,
${user.name}
${user.role}`;
  }

  softenTone(body, user) {
    return `Hey everyone! 👋

Hope you all had a great day! Here is a quick snapshot of what got done and what's on deck next:

${body.replace(/^Hi Team,/i, '').replace(/^Dear Team,/i, '').trim()}

Cheers,
${user.name}`;
  }

  appendCustomContent(body, instruction, user) {
    return `${body}\n\nNote / Update: ${instruction}`;
  }

  generateReasoning(prompt, recipients, tone) {
    return `Synthesized prompt into structured ${tone} corporate email format. Selected ${recipients.to.length} TO and ${recipients.cc.length} CC recipients from directory.`;
  }
}

module.exports = new AIService();
