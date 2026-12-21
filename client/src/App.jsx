import React, { useState, useEffect } from 'react';
import SimpleNavbar from './components/SimpleNavbar';
import VoiceChatBox from './components/VoiceChatBox';
import ConnectOutlookModal from './components/ConnectOutlookModal';
import RecipientTickSelector from './components/RecipientTickSelector';
import ScheduleModal from './components/ScheduleModal';
import ScheduledQueueModal from './components/ScheduledQueueModal';
import EODTablePreview from './components/EODTablePreview';
import WeeklyTaskChartModal from './components/WeeklyTaskChartModal';
import {
  defaultUser,
  defaultContacts,
  defaultPresetGroups,
  defaultWeeklyDays,
  getDefaultNexoraSchedule,
  getClientTodaySchedule,
  generateClientDraft,
  generateClientHtmlTable,
  generateClientTextFormat,
  resolveProjectTopicTitle
} from './services/clientEmailService';
import {
  Send,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  Paperclip,
  X,
  RefreshCw,
  Globe,
  Trash2,
  Calendar,
  Plane,
  Key,
  BarChart2,
  Download,
  Users,
  Table2
} from 'lucide-react';

function getTodaySubject() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `Daily Status Report [${dd}-${mm}-${yyyy}]`;
}

function buildCompactDeeplinkBody(body = '', scheduleData = null) {
  if (scheduleData) {
    const pTopics = (scheduleData.plannedToday?.topics || scheduleData.plannedToday?.react || []).slice(0, 5);
    const pTasks = (scheduleData.plannedToday?.tasks || []).slice(0, 5);
    const cTopics = (scheduleData.completedToday?.topics || scheduleData.completedToday?.react || []).slice(0, 5);
    const cTasks = (scheduleData.completedToday?.tasks || []).slice(0, 5);
    const pending = Array.isArray(scheduleData.pending) && scheduleData.pending.length > 0
      ? scheduleData.pending.join(', ')
      : 'N/A';
    const challenges = Array.isArray(scheduleData.challenges) && scheduleData.challenges.length > 0
      ? scheduleData.challenges.join(', ')
      : 'N/A';
    const isNextNA = scheduleData.plannedNextDay?.isNA;
    const nTopics = (scheduleData.plannedNextDay?.topics || scheduleData.plannedNextDay?.react || []).slice(0, 5);
    const nTasks = (scheduleData.plannedNextDay?.tasks || []).slice(0, 5);
    const title = resolveProjectTopicTitle(scheduleData.topicCategory);
    const fmt = (arr) => arr.map((x) => `- ${x}`).join('\n');

    const lines = [
      'Hi Nafisa Khanam Pathan mam and Prasanna Gunji Mam,',
      'Good evening,',
      'Please find below the task summary for today',
      '',
      `Technology: ${scheduleData.technology || 'Web Development'}`,
      '',
      `Planned Tasks (Today) - 1. ${title}:`,
      fmt(pTopics),
      '2. Tasks:',
      fmt(pTasks),
      '',
      `Completed Tasks (Today) - 1. ${title}:`,
      fmt(cTopics),
      '2. Tasks:',
      fmt(cTasks),
      '',
      `Pending Tasks: ${pending}`,
      '',
      isNextNA
        ? 'Planned Tasks (Next Day): N/A'
        : `Planned Tasks (Next Day) - 1. ${title}:\n${fmt(nTopics)}\n2. Tasks:\n${fmt(nTasks)}`,
      '',
      `Challenges / Blockers: ${challenges}`
    ];
    let compact = lines.join('\n');
    while (encodeURIComponent(compact).length > 1650 && compact.length > 200) {
      compact = compact.substring(0, compact.length - 80);
    }
    if (compact.length < lines.join('\n').length) {
      compact = compact.trimEnd() + '\n...';
    }
    return compact;
  }

  let cleaned = (body || '')
    .replace(/^\+[-+]+\+$/gm, '')
    .replace(/^\|\s*/gm, '')
    .replace(/\s*\|$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (encodeURIComponent(cleaned).length <= 1650) return cleaned;
  while (encodeURIComponent(cleaned).length > 1620 && cleaned.length > 200) {
    cleaned = cleaned.substring(0, cleaned.length - 80);
  }
  return cleaned.trimEnd() + '...';
}

export default function App() {
  const initialNexora = getDefaultNexoraSchedule();

  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('mailcraft_theme') === 'dark';
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('mailcraft_theme', isDark ? 'dark' : 'light');
    } catch (e) {}
  }, [isDark]);

  // App Data States
  const [currentUser, setCurrentUser] = useState(defaultUser);
  const [allUsers, setAllUsers] = useState([defaultUser]);
  const [allContacts, setAllContacts] = useState(defaultContacts);
  const [presetGroups, setPresetGroups] = useState(defaultPresetGroups);
  const [mailboxData, setMailboxData] = useState({ drafts: [], sent: [], scheduled: [], stats: {} });
  const [weeklySchedule, setWeeklySchedule] = useState(() => {
    try {
      const stored = localStorage.getItem('mailcraft_weekly_schedule');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return defaultWeeklyDays;
  });

  const [chatMessages, setChatMessages] = useState([]);

  // Email Composer States
  const [subject, setSubject] = useState(getTodaySubject());
  const [scheduleData, setScheduleData] = useState(initialNexora);
  const [htmlBody, setHtmlBody] = useState(() => generateClientHtmlTable(initialNexora));
  const [body, setBody] = useState(() => generateClientTextFormat(initialNexora));
  const [isEODTable, setIsEODTable] = useState(true);
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'text'
  const [workspaceTab, setWorkspaceTab] = useState('composer'); // 'composer' | 'recipients'

  const [isSyncingInbox, setIsSyncingInbox] = useState(false);
  const [selectedTo, setSelectedTo] = useState([defaultContacts[0], defaultContacts[1]]);
  const [selectedCc, setSelectedCc] = useState([defaultContacts[3]]);
  const [attachments, setAttachments] = useState([]);

  // Loading States
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Modals
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduledQueueOpen, setScheduledQueueOpen] = useState(false);
  const [weeklyChartModalOpen, setWeeklyChartModalOpen] = useState(false);

  // Toast
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success', subtitle = null) => {
    setToast({ message, type, subtitle });
    setTimeout(() => setToast(null), 6000);
  };

  const fetchInitialData = async (userId = null) => {
    try {
      const headers = userId ? { 'x-user-id': userId } : {};

      const userRes = await fetch('/api/auth/me', { headers }).catch(() => null);
      if (userRes && userRes.ok) {
        const userData = await userRes.json().catch(() => null);
        if (userData?.success && userData.user) setCurrentUser(userData.user);
      }

      const allUsersRes = await fetch('/api/auth/users').catch(() => null);
      if (allUsersRes && allUsersRes.ok) {
        const allUsersData = await allUsersRes.json().catch(() => null);
        if (allUsersData?.success && allUsersData.users) setAllUsers(allUsersData.users);
      }

      const contactsRes = await fetch('/api/contacts').catch(() => null);
      if (contactsRes && contactsRes.ok) {
        const contactsData = await contactsRes.json().catch(() => null);
        if (contactsData?.success && contactsData.contacts?.length > 0) setAllContacts(contactsData.contacts);
      }

      const groupsRes = await fetch('/api/contacts/groups').catch(() => null);
      if (groupsRes && groupsRes.ok) {
        const groupsData = await groupsRes.json().catch(() => null);
        if (groupsData?.success && groupsData.groups?.length > 0) setPresetGroups(groupsData.groups);
      }

      const mailboxRes = await fetch('/api/emails/mailbox', { headers }).catch(() => null);
      if (mailboxRes && mailboxRes.ok) {
        const mailboxOverview = await mailboxRes.json().catch(() => null);
        if (mailboxOverview?.success && mailboxOverview.drafts) setMailboxData(mailboxOverview);
      }
    } catch (err) {
      console.warn('Backend API unavailable, using autonomous offline client data:', err);
    }
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

  const handleScheduleUpdated = (days) => {
    if (Array.isArray(days) && days.length > 0) {
      setWeeklySchedule(days);
      try {
        localStorage.setItem('mailcraft_weekly_schedule', JSON.stringify(days));
      } catch (e) {}
    }
  };

  const handleInlineScheduleEdit = (updatedSchedule) => {
    setScheduleData(updatedSchedule);
    setHtmlBody(generateClientHtmlTable(updatedSchedule));
    setBody(generateClientTextFormat(updatedSchedule));
  };

  const handleVoiceOrChatAnalyze = async (spokenOrTypedText, meta = {}) => {
    const cleanInput = (spokenOrTypedText || '').trim();
    if (!cleanInput) {
      showToast('Please speak or type your update first', 'error');
      return;
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: cleanInput,
      source: meta.source || 'text'
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setIsGenerating(true);

    try {
      let data = null;

      try {
        const res = await fetch('/api/ai/generate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser?.id || 'usr-althaf'
          },
          body: JSON.stringify({
            prompt: cleanInput,
            tone: 'professional',
            attachments,
            existingSchedule: isEODTable ? scheduleData : null
          })
        });
        if (res && res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            const json = await res.json().catch(() => null);
            if (json && json.success) data = json;
          }
        }
      } catch (networkErr) {
        console.warn('Server API unavailable, using autonomous client analyzer');
      }

      if (!data) {
        const todayDate = new Date();
        let dayOfWeek = todayDate.getDay();
        if (dayOfWeek === 0 || dayOfWeek === 6) dayOfWeek = 1;
        data = generateClientDraft(
          cleanInput,
          'professional',
          dayOfWeek,
          weeklySchedule,
          isEODTable ? scheduleData : null
        );
      }

      if (data && data.success && data.draft) {
        let normalizedSchedule = data.draft.scheduleData;
        if (normalizedSchedule) {
          normalizedSchedule = {
            ...normalizedSchedule,
            topicCategory: resolveProjectTopicTitle(normalizedSchedule.topicCategory),
            nextDayTopicCategory: resolveProjectTopicTitle(normalizedSchedule.nextDayTopicCategory)
          };
        }

        const nextHtml = normalizedSchedule
          ? generateClientHtmlTable(normalizedSchedule)
          : data.draft.htmlBody || '';
        const nextText = normalizedSchedule
          ? generateClientTextFormat(normalizedSchedule)
          : data.draft.body;

        setSubject(data.draft.subject);
        setBody(nextText);
        setHtmlBody(nextHtml);
        setIsEODTable(Boolean(data.draft.isEODTable));
        setScheduleData(normalizedSchedule || null);
        if (data.draft.isEODTable) {
          setViewMode('table');
          setWorkspaceTab('composer');
        }
        if (data.draft.suggestedTo?.length > 0) setSelectedTo(data.draft.suggestedTo);
        if (data.draft.suggestedCc?.length > 0) setSelectedCc(data.draft.suggestedCc);

        const plannedCount = normalizedSchedule?.plannedToday?.tasks?.length || 0;
        const completedCount = normalizedSchedule?.completedToday?.tasks?.length || 0;
        const nextDayCount = normalizedSchedule?.plannedNextDay?.tasks?.length || 0;

        setChatMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.draft.isEODTable
              ? `Updated Nexora EOD Table (${plannedCount} Planned, ${completedCount} Completed, ${nextDayCount} Next Day points).`
              : `Prepared "${data.draft.subject}".`
          }
        ]);

        showToast(
          data.draft.isEODTable ? 'Nexora EOD Table Updated!' : 'Email Draft Generated!'
        );
      } else {
        showToast(data?.error || 'Failed to analyze input', 'error');
      }
    } catch (err) {
      console.error('Error analyzing input:', err);
      showToast('Error analyzing input', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleQuickCategory = (type) => {
    if (type === 'leave') {
      handleVoiceOrChatAnalyze(
        'I would like to apply for leave for tomorrow due to personal issue. Please grant me leave for one day.',
        { source: 'preset' }
      );
    } else if (type === 'eod') {
      const freshNexora = getDefaultNexoraSchedule();
      setScheduleData(freshNexora);
      setHtmlBody(generateClientHtmlTable(freshNexora));
      setBody(generateClientTextFormat(freshNexora));
      setIsEODTable(true);
      setViewMode('table');
      setWorkspaceTab('composer');
      setSubject(getTodaySubject());
      const prasanna = allContacts.find((c) => c.email.includes('prasanna')) || defaultContacts[0];
      const nafisa = allContacts.find((c) => c.email.includes('nafisa')) || defaultContacts[1];
      setSelectedTo([prasanna, nafisa]);
      showToast('Nexora EOD Table loaded');
    }
  };

  const handleSyncInbox = async () => {
    setIsSyncingInbox(true);
    try {
      const res = await fetch('/api/emails/sync-inbox-tasks', {
        method: 'POST',
        headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
      });
      const data = res && res.ok ? await res.json().catch(() => null) : null;
      if (data?.success) {
        showToast(`Synced: ${data.sheet?.title || 'Inbox Tasks'}`);
      } else {
        showToast(data?.error || 'Could not sync inbox tasks', 'error');
      }
    } catch (err) {
      showToast('Error communicating with inbox sync service', 'error');
    } finally {
      setIsSyncingInbox(false);
    }
  };

  const handleSelectDayForEOD = async (selectedDayOrNumber, allDaysList = null) => {
    try {
      const daysList = Array.isArray(allDaysList) && allDaysList.length > 0 ? allDaysList : weeklySchedule;
      const dayNumber =
        typeof selectedDayOrNumber === 'object' && selectedDayOrNumber !== null
          ? Number(selectedDayOrNumber.dayNumber || 1)
          : Number(selectedDayOrNumber || 1);

      if (Array.isArray(allDaysList) && allDaysList.length > 0) {
        setWeeklySchedule(allDaysList);
        try {
          localStorage.setItem('mailcraft_weekly_schedule', JSON.stringify(allDaysList));
        } catch (e) {}
      }

      const schedule = getClientTodaySchedule(dayNumber, daysList);
      schedule.topicCategory = resolveProjectTopicTitle(schedule.topicCategory);
      schedule.nextDayTopicCategory = resolveProjectTopicTitle(schedule.nextDayTopicCategory);

      setScheduleData(schedule);
      setHtmlBody(generateClientHtmlTable(schedule));
      setBody(generateClientTextFormat(schedule));
      setIsEODTable(true);
      setViewMode('table');
      setWorkspaceTab('composer');
      setSubject(getTodaySubject());

      const prasanna = allContacts.find((c) => c.email.includes('prasanna')) || defaultContacts[0];
      const nafisa = allContacts.find((c) => c.email.includes('nafisa')) || defaultContacts[1];
      setSelectedTo([prasanna, nafisa]);

      showToast(`Loaded Day ${dayNumber} into Nexora Table`);
    } catch (err) {
      showToast('Error setting active day for EOD', 'error');
    }
  };

  const handleSaveDraft = async () => {
    if (!subject && !body) {
      showToast('Please generate or enter email content first', 'error');
      return;
    }

    setIsSavingDraft(true);
    try {
      let data = null;
      try {
        const res = await fetch('/api/emails/draft', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser?.id || 'usr-althaf'
          },
          body: JSON.stringify({
            subject,
            body,
            htmlBody: htmlBody || null,
            toRecipients: selectedTo,
            ccRecipients: selectedCc,
            attachments
          })
        });

        if (res && res.ok) {
          const ct = res.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            data = await res.json().catch(() => null);
          }
        }
      } catch (netErr) {}

      if (data && data.success) {
        showToast(
          data.result?.realDraftCreated ? 'Saved into Real Outlook Drafts!' : 'Draft saved in MailCraft'
        );
        refreshMailbox();
      } else {
        const newDraft = {
          id: `draft-${Date.now()}`,
          subject,
          body,
          html_body: htmlBody || null,
          status: 'draft',
          created_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
        };
        try {
          const stored = localStorage.getItem('mailcraft_saved_drafts');
          const draftsList = stored ? JSON.parse(stored) : [];
          draftsList.unshift(newDraft);
          localStorage.setItem('mailcraft_saved_drafts', JSON.stringify(draftsList.slice(0, 30)));
        } catch (e) {}
        showToast('Draft saved locally');
      }
    } catch (err) {
      showToast('Error saving draft', 'error');
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleScheduleConfirm = async (scheduledTime) => {
    if (selectedTo.length === 0) {
      showToast('Please select at least one TO recipient', 'error');
      return;
    }

    try {
      const res = await fetch('/api/emails/schedule', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || 'usr-althaf'
        },
        body: JSON.stringify({
          subject,
          body,
          htmlBody: htmlBody || null,
          toRecipients: selectedTo,
          ccRecipients: selectedCc,
          attachments,
          scheduledTime
        })
      });

      const data = res && res.ok ? await res.json().catch(() => null) : null;
      if (data?.success) {
        const timeStr = new Date(scheduledTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        });
        showToast(`Email scheduled for ${timeStr}`);
        refreshMailbox();
      } else {
        showToast(data?.error || 'Failed to schedule email', 'error');
      }
    } catch (err) {
      showToast('Error scheduling email', 'error');
    }
  };

  const handleSendDirect = async () => {
    if (selectedTo.length === 0) {
      showToast('Please select at least one TO recipient', 'error');
      return;
    }
    if (!subject) {
      showToast('Please enter an email subject line', 'error');
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch('/api/emails/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': currentUser?.id || 'usr-althaf'
        },
        body: JSON.stringify({
          subject,
          body,
          htmlBody: htmlBody || null,
          toRecipients: selectedTo,
          ccRecipients: selectedCc,
          attachments
        })
      });

      const data = res && res.ok ? await res.json().catch(() => null) : null;
      if (data?.success) {
        showToast(
          data.result?.realEmailSent
            ? `Email sent from ${data.result.from}!`
            : 'Email processed (Connect Outlook credentials above to send live)'
        );
        refreshMailbox();
      } else {
        showToast(data?.error || 'Failed to send email via Outlook', 'error');
      }
    } catch (err) {
      showToast('Error sending email via Outlook', 'error');
    } finally {
      setIsSending(false);
    }
  };

  // Direct Web Outlook Redirect with Clipboard Table + Actual Nexora Body
  const handleOpenInChromeOutlook = async () => {
    // 1. Copy formatted HTML table to clipboard so user can also Ctrl+V rich bordered table
    try {
      const container = document.getElementById('eod-table-container');
      const richHtml = container ? container.innerHTML : htmlBody;
      const plainText = container ? container.innerText : body;

      if (richHtml && navigator.clipboard && window.ClipboardItem) {
        const htmlBlob = new Blob([richHtml], { type: 'text/html' });
        const textBlob = new Blob([plainText || ''], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob
          })
        ]);
      } else if (plainText && navigator.clipboard) {
        await navigator.clipboard.writeText(plainText);
      }
    } catch (clipErr) {
      console.warn('Clipboard write error:', clipErr);
    }

    // 2. Get direct Graph draft webLink (with rich HTML table) or Outlook compose deeplink (with actual Nexora text)
    try {
      let url = '';
      let isGraphDraft = false;
      try {
        const res = await fetch('/api/emails/web-outlook-link', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-user-id': currentUser?.id || 'usr-althaf'
          },
          body: JSON.stringify({
            toRecipients: selectedTo,
            ccRecipients: selectedCc,
            subject,
            body,
            htmlBody,
            scheduleData
          })
        });
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.success && data.url) {
            url = data.url;
            isGraphDraft = Boolean(data.isGraphDraft);
          }
        }
      } catch (e) {}

      if (!url) {
        const toParam = selectedTo.map((c) => c.email).join(';');
        const ccParam = selectedCc.map((c) => c.email).join(';');
        const baseUrl =
          currentUser?.outlook_type === 'personal'
            ? 'https://outlook.live.com/mail/0/deeplink/compose'
            : 'https://outlook.office.com/mail/deeplink/compose';
        const compactBody = buildCompactDeeplinkBody(body, scheduleData);
        const parts = [];
        if (toParam) parts.push(`to=${encodeURIComponent(toParam)}`);
        if (ccParam) parts.push(`cc=${encodeURIComponent(ccParam)}`);
        if (subject) parts.push(`subject=${encodeURIComponent(subject)}`);
        if (compactBody) parts.push(`body=${encodeURIComponent(compactBody)}`);
        url = `${baseUrl}?${parts.join('&')}`;
      }

      window.open(url, '_blank', 'noopener,noreferrer');
      showToast(
        isGraphDraft
          ? 'Opened Web Outlook with your full HTML table draft!'
          : 'Redirected to Web Outlook with your Nexora text!',
        'success',
        isGraphDraft
          ? 'Draft opened directly in Outlook Web.'
          : 'Your formatted bordered table is also copied to clipboard (press Ctrl+V inside Outlook if you want bordered table styling).'
      );
    } catch (err) {
      showToast('Could not open Web Outlook', 'error');
    }
  };

  const handleDownloadEmlDraft = async () => {
    try {
      const container = document.getElementById('eod-table-container');
      const richHtml = container ? container.innerHTML : htmlBody;
      let downloaded = false;

      try {
        const res = await fetch('/api/emails/download-draft-eml', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            toRecipients: selectedTo,
            ccRecipients: selectedCc,
            subject,
            body,
            htmlBody: richHtml
          })
        });

        if (res && res.ok) {
          const blob = await res.blob();
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Nexora_EOD_Draft_${Date.now()}.eml`;
          document.body.appendChild(a);
          a.click();
          window.URL.revokeObjectURL(url);
          document.body.removeChild(a);
          downloaded = true;
        }
      } catch (netErr) {}

      if (!downloaded) {
        const toHeader = selectedTo.map((c) => `"${c.name}" <${c.email}>`).join(', ');
        const ccHeader = selectedCc.map((c) => `"${c.name}" <${c.email}>`).join(', ');
        const boundary = `----=_NextPart_${Date.now()}`;
        const emlContent = [
          `To: ${toHeader}`,
          ccHeader ? `Cc: ${ccHeader}` : '',
          `Subject: ${subject}`,
          `X-Unsent: 1`,
          `MIME-Version: 1.0`,
          `Content-Type: multipart/alternative; boundary="${boundary}"`,
          '',
          `--${boundary}`,
          `Content-Type: text/plain; charset=utf-8`,
          '',
          body,
          '',
          `--${boundary}`,
          `Content-Type: text/html; charset=utf-8`,
          '',
          richHtml || body.replace(/\n/g, '<br/>'),
          '',
          `--${boundary}--`
        ]
          .filter((line) => line !== null)
          .join('\r\n');

        const blob = new Blob([emlContent], { type: 'message/rfc822' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Nexora_EOD_Draft_${Date.now()}.eml`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }

      showToast('Downloaded .eml draft');
    } catch (err) {
      showToast('Error downloading Outlook draft', 'error');
    }
  };

  const handleFileUpload = async (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const formData = new FormData();
      formData.append('file', file);

      try {
        const res = await fetch('/api/attachments/upload', {
          method: 'POST',
          body: formData
        });
        const data = await res.json();
        if (data.success && data.attachment) {
          setAttachments((prev) => [...prev, data.attachment]);
          showToast(`Attached: ${data.attachment.original_name}`, 'info');
        }
      } catch (err) {
        showToast('Error uploading attachment', 'error');
      }
    }
  };

  const handleClearAll = () => {
    setSubject('');
    setBody('');
    setHtmlBody('');
    setIsEODTable(false);
    setScheduleData(null);
    setAttachments([]);
  };

  const refreshMailbox = async () => {
    try {
      const res = await fetch('/api/emails/mailbox', {
        headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
      });
      const data = await res.json();
      if (data.success) setMailboxData(data);
    } catch (err) {
      console.error('Mailbox refresh error:', err);
    }
  };

  const isConnected = Boolean(currentUser?.outlook_connected && currentUser?.outlook_email);

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-[#0078d4] selection:text-white transition-colors">
      <SimpleNavbar
        currentUser={currentUser}
        allUsers={allUsers}
        onSwitchUser={fetchInitialData}
        onOpenConnectModal={() => setConnectModalOpen(true)}
        onOpenScheduled={() => setScheduledQueueOpen(true)}
        scheduledCount={mailboxData?.stats?.scheduledCount || 0}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />

      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        {!isConnected && (
          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2.5">
              <Key className="w-4 h-4 text-[#0078d4] dark:text-sky-400 flex-shrink-0" />
              <p className="text-slate-700 dark:text-slate-300">
                Connect your Microsoft 365 account to open rich HTML drafts and send directly from Outlook.
              </p>
            </div>
            <button
              onClick={() => setConnectModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-[#0078d4] hover:bg-[#106ebe] text-white font-bold whitespace-nowrap"
            >
              Connect Real Outlook
            </button>
          </div>
        )}

        {/* Simple Top Action Bar */}
        <section className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-2.5 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickCategory('eod')}
              className="px-3.5 py-1.5 rounded-xl bg-[#0078d4] hover:bg-[#106ebe] text-white text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Nexora EOD</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickCategory('leave')}
              className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <Plane className="w-3.5 h-3.5 text-[#0078d4]" />
              <span>Apply Leave</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWeeklyChartModalOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center space-x-1.5 transition-colors"
            >
              <BarChart2 className="w-3.5 h-3.5 text-[#0078d4]" />
              <span>Schedule Hub</span>
            </button>

            <button
              type="button"
              onClick={handleSyncInbox}
              disabled={isSyncingInbox}
              className="px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white font-bold text-xs flex items-center space-x-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingInbox ? 'animate-spin' : ''}`} />
              <span>{isSyncingInbox ? 'Syncing...' : 'Sync Outlook'}</span>
            </button>
          </div>
        </section>

        {/* Simple Two-Column Layout (Stacks cleanly on tablet/mobile, side-by-side on desktop) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left: Simple Voice + Chat Prompt Box */}
          <div className="xl:col-span-5 xl:sticky xl:top-20">
            <VoiceChatBox
              onAnalyzeInput={handleVoiceOrChatAnalyze}
              chatMessages={chatMessages}
              onClearChat={() => setChatMessages([])}
              isGenerating={isGenerating}
            />
          </div>

          {/* Right: EOD Table & Outlook Dispatch */}
          <div className="xl:col-span-7 min-w-0">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('composer')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors ${
                      workspaceTab === 'composer'
                        ? 'bg-[#0078d4] text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>EOD Table</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('recipients')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors ${
                      workspaceTab === 'recipients'
                        ? 'bg-[#0078d4] text-white'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Recipients ({selectedTo.length} TO)</span>
                  </button>
                </div>

                {workspaceTab === 'composer' && isEODTable && (
                  <div className="flex items-center space-x-1 bg-white dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                        viewMode === 'table' ? 'bg-[#0078d4] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Table
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('text')}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold ${
                        viewMode === 'text' ? 'bg-[#0078d4] text-white' : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      Text
                    </button>
                  </div>
                )}
              </div>

              {workspaceTab === 'recipients' ? (
                <div className="p-4">
                  <RecipientTickSelector
                    allContacts={allContacts}
                    presetGroups={presetGroups}
                    selectedTo={selectedTo}
                    selectedCc={selectedCc}
                    onUpdateTo={setSelectedTo}
                    onUpdateCc={setSelectedCc}
                  />
                </div>
              ) : (
                <div className="p-4 sm:p-5 space-y-4">
                  {/* TO / CC Compact Row */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        <span className="font-bold text-slate-600 dark:text-slate-400">TO:</span>
                        {selectedTo.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-blue-100/80 dark:bg-blue-950 text-[#005a9e] dark:text-sky-300 font-semibold"
                          >
                            <span>{c.name}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedTo((prev) => prev.filter((x) => x.id !== c.id))}
                              className="hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('recipients')}
                        className="text-[11px] font-bold text-[#0078d4] hover:underline whitespace-nowrap"
                      >
                        Edit
                      </button>
                    </div>
                  </div>

                  {/* Subject */}
                  <div>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Email subject..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#0078d4] rounded-xl px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* Table or Plain Text */}
                  {isEODTable && viewMode === 'table' && scheduleData ? (
                    <EODTablePreview
                      scheduleData={scheduleData}
                      user={currentUser}
                      onUpdateSchedule={handleInlineScheduleEdit}
                    />
                  ) : (
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={12}
                      placeholder="Your EOD summary appears here..."
                      className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-[#0078d4] rounded-xl p-3.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none resize-y"
                    />
                  )}

                  {/* Attachments */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-[#0078d4]" />
                        <span>Attach</span>
                        <input type="file" onChange={handleFileUpload} className="hidden" />
                      </label>
                      {attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center space-x-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                        >
                          <span className="truncate max-w-[120px]">{att.original_name}</span>
                          <button
                            type="button"
                            onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-semibold text-slate-500 hover:text-rose-600 flex items-center space-x-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  {/* Dispatch Actions */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={handleOpenInChromeOutlook}
                        className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 border-2 border-[#0078d4] text-xs font-bold text-[#0078d4] dark:text-sky-300 transition-colors"
                      >
                        <Globe className="w-4 h-4 flex-shrink-0" />
                        <span>Open Web Outlook</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSendDirect}
                        disabled={isSending || selectedTo.length === 0}
                        className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-[#0078d4] hover:bg-[#106ebe] text-white text-xs font-bold disabled:opacity-50 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{isSending ? 'Sending...' : 'Send Now'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        disabled={isSavingDraft || (!subject && !body)}
                        className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold text-slate-800 dark:text-slate-200 disabled:opacity-50 transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0078d4] flex-shrink-0" />
                        <span>{isSavingDraft ? 'Saving...' : 'Save Draft'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setScheduleModalOpen(true)}
                        disabled={selectedTo.length === 0}
                        className="flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-900 dark:text-amber-200 disabled:opacity-50 transition-colors"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
                        <span>Schedule</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadEmlDraft}
                      className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                      <span>Download Outlook .eml File (Opens directly with HTML Table)</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md">
          <div
            className={`p-3.5 rounded-xl shadow-xl border flex items-start space-x-2.5 bg-white dark:bg-slate-900 ${
              toast.type === 'success'
                ? 'border-emerald-300 dark:border-emerald-800'
                : toast.type === 'error'
                ? 'border-rose-300 dark:border-rose-800'
                : 'border-blue-300 dark:border-blue-800'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />}
            {toast.type === 'info' && <Globe className="w-4 h-4 text-[#0078d4] flex-shrink-0 mt-0.5" />}

            <div className="flex-1 pr-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">{toast.message}</p>
              {toast.subtitle && <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{toast.subtitle}</p>}
            </div>

            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-700">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ConnectOutlookModal
        isOpen={connectModalOpen}
        onClose={() => setConnectModalOpen(false)}
        currentUser={currentUser}
        onSaveCredentials={(user) => {
          setCurrentUser(user);
          showToast(`Logged in to Outlook as ${user.outlook_email}`, 'success');
        }}
        onDisconnect={async () => {
          await fetch('/api/auth/disconnect-outlook', {
            method: 'POST',
            headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
          });
          fetchInitialData();
          setConnectModalOpen(false);
          showToast('Outlook account logged out', 'info');
        }}
      />

      <ScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        onScheduleConfirm={handleScheduleConfirm}
        currentSubject={subject}
        toCount={selectedTo.length}
        ccCount={selectedCc.length}
      />

      <ScheduledQueueModal
        isOpen={scheduledQueueOpen}
        onClose={() => setScheduledQueueOpen(false)}
        scheduledEmails={mailboxData?.scheduled || []}
        onCancelScheduled={async (id) => {
          await fetch(`/api/emails/scheduled/${id}`, {
            method: 'DELETE',
            headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
          });
          refreshMailbox();
          showToast('Scheduled email cancelled', 'info');
        }}
        onSendNow={async (id) => {
          await fetch(`/api/emails/scheduled/${id}/send-now`, {
            method: 'POST',
            headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
          });
          refreshMailbox();
          showToast('Scheduled email dispatched!', 'success');
        }}
        onRefresh={refreshMailbox}
      />

      <WeeklyTaskChartModal
        isOpen={weeklyChartModalOpen}
        onClose={() => setWeeklyChartModalOpen(false)}
        onSelectDayForEOD={handleSelectDayForEOD}
        onScheduleUpdated={handleScheduleUpdated}
        currentActiveDay={scheduleData?.activeDayNumber || 5}
        initialTab="chart"
      />
    </div>
  );
}
