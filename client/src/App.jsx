import React, { useState, useEffect } from 'react';
import SimpleNavbar from './components/SimpleNavbar';
import VoiceChatBox from './components/VoiceChatBox';
import ConnectOutlookModal from './components/ConnectOutlookModal';
import RecipientTickSelector from './components/RecipientTickSelector';
import ScheduleModal from './components/ScheduleModal';
import ScheduledQueueModal from './components/ScheduledQueueModal';
import EODTablePreview from './components/EODTablePreview';
import WeeklyTaskChartModal from './components/WeeklyTaskChartModal';
import OutlookHelperModal from './components/OutlookHelperModal';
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
  Briefcase,
  Plane,
  CheckSquare,
  Key,
  BarChart2,
  Download,
  Users,
  Table2,
  SlidersHorizontal,
  Layers,
  ListChecks,
  ShieldCheck
} from 'lucide-react';

function getTodaySubject() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  return `Daily Status Report [${dd}-${mm}-${yyyy}]`;
}

export default function App() {
  const initialNexora = getDefaultNexoraSchedule();

  // Theme State (Light / Executive Dark)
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

  // Voice & Chat Messages
  const [chatMessages, setChatMessages] = useState([]);

  // Email Composer States
  const [tone, setTone] = useState('professional');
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
  const [weeklyChartInitialTab, setWeeklyChartInitialTab] = useState('chart');
  const [outlookHelperOpen, setOutlookHelperOpen] = useState(false);
  const [webOutlookUrl, setWebOutlookUrl] = useState('');

  // Toast
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success', subtitle = null) => {
    setToast({ message, type, subtitle });
    setTimeout(() => setToast(null), 7000);
  };

  useEffect(() => {
    fetchInitialData();
  }, []);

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

  // Core Voice / Chat Box Analyzer & Draft Generator
  const handleVoiceOrChatAnalyze = async (spokenOrTypedText, meta = {}) => {
    const cleanInput = (spokenOrTypedText || '').trim();
    if (!cleanInput) {
      showToast('Please speak or type your task update first', 'error');
      return;
    }

    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: cleanInput,
      source: meta.source || 'text',
      audioUrl: meta.audioUrl || null,
      durationSec: meta.durationSec || 0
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
            tone,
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
          tone,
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
        const projectLabel = normalizedSchedule?.topicCategory || 'Nexora';

        const assistantMsg = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.draft.isEODTable
            ? `Analyzed your ${meta.source === 'voice' ? 'voice note' : 'message'} and updated the ${projectLabel} EOD table with ${plannedCount} planned and ${completedCount} completed task points.`
            : `Prepared draft "${data.draft.subject}" and matched ${data.draft.suggestedTo?.length || 0} TO and ${data.draft.suggestedCc?.length || 0} CC recipients.`,
          summary: data.draft.isEODTable
            ? {
                project: projectLabel,
                plannedCount,
                completedCount
              }
            : null
        };
        setChatMessages((prev) => [...prev, assistantMsg]);

        showToast(
          data.draft.isEODTable ? `${projectLabel} EOD Table Updated!` : 'Email Draft Generated!',
          'success',
          data.draft.isEODTable
            ? `Updated 1. ${projectLabel}: & 2.Tasks: for Planned (${plannedCount}) & Completed (${completedCount}) rows.`
            : 'Auto-filled subject, body, and recipients.'
        );
      } else {
        showToast(data?.error || 'Failed to analyze input', 'error');
      }
    } catch (err) {
      console.error('Error analyzing voice/chat input:', err);
      showToast('Error analyzing input', 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  // 1-Click Quick Actions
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
      showToast('Nexora Project EOD Table Ready', 'success', 'Speak into the mic to populate today’s tasks.');
    } else if (type === 'project') {
      handleVoiceOrChatAnalyze(
        'Draft project recommendation: proposed architectural performance upgrades to reduce API latency and enhance staging reliability for Nexora Q4 release.',
        { source: 'preset' }
      );
    } else if (type === 'qa') {
      handleVoiceOrChatAnalyze(
        'Draft sprint release: Nexora staging build v2.4 deployed for QA regression testing. Sign-off requested by noon tomorrow.',
        { source: 'preset' }
      );
    }
  };

  const handleSyncInbox = async () => {
    setIsSyncingInbox(true);
    try {
      const res = await fetch('/api/emails/sync-inbox-tasks', {
        method: 'POST',
        headers: { 'x-user-id': currentUser?.id || 'usr-althaf' }
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          `Synced: ${data.sheet?.title || 'Inbox Tasks'}!`,
          'success',
          `Loaded from ${data.syncSource}.`
        );
      } else {
        showToast(data.error || 'Could not sync inbox tasks', 'error');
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

      const htmlTable = generateClientHtmlTable(schedule);
      const bodyText = generateClientTextFormat(schedule);

      fetch('/api/emails/set-active-eod-day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dayNumber })
      }).catch(() => {});

      setScheduleData(schedule);
      setHtmlBody(htmlTable);
      setBody(bodyText);
      setIsEODTable(true);
      setViewMode('table');
      setWorkspaceTab('composer');
      setSubject(getTodaySubject());

      const prasanna = allContacts.find((c) => c.email.includes('prasanna')) || defaultContacts[0];
      const nafisa = allContacts.find((c) => c.email.includes('nafisa')) || defaultContacts[1];
      setSelectedTo([prasanna, nafisa]);

      showToast(
        `Loaded Day ${dayNumber} (${schedule?.activeDayName || 'Workday'}) into Nexora Table!`,
        'success'
      );
    } catch (err) {
      console.error('Error selecting day for EOD:', err);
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
        if (data.result?.realDraftCreated) {
          showToast(
            'Saved into your Real Outlook Drafts!',
            'success',
            'Synchronized directly to your Outlook account.'
          );
        } else {
          showToast(
            'Draft saved in MailCraft',
            'info',
            'Connect your real Outlook account above to sync into Outlook Drafts.'
          );
        }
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
        showToast('Draft saved locally!', 'success', 'Preserved in browser storage.');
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

      const data = await res.json();
      if (data.success) {
        const timeStr = new Date(scheduledTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit'
        });
        showToast(
          `Email scheduled for ${timeStr}!`,
          'success',
          `Background timer will automatically dispatch it at ${timeStr}.`
        );
        refreshMailbox();
      } else {
        showToast(data.error || 'Failed to schedule email', 'error');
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

      const data = await res.json();
      if (data.success) {
        if (data.result.realEmailSent) {
          showToast(
            `Email delivered from ${data.result.from}!`,
            'success',
            `Dispatched to ${data.result.deliveredToCount} recipients.`
          );
        } else {
          showToast(
            'Email processed in MailCraft',
            'info',
            'Log in with your Outlook account above to send to live mailboxes.'
          );
        }
        refreshMailbox();
      } else {
        showToast(data.error || 'Failed to send email via Outlook', 'error');
      }
    } catch (err) {
      showToast('Error sending email via Outlook', 'error');
    } finally {
      setIsSending(false);
    }
  };

  const handleOpenInChromeOutlook = async () => {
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

    try {
      let url = '';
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
            body
          })
        });
        if (res && res.ok) {
          const data = await res.json().catch(() => null);
          if (data && data.success && data.url) url = data.url;
        }
      } catch (e) {}

      if (!url) {
        const toParam = selectedTo.map((c) => c.email).join(';');
        const ccParam = selectedCc.map((c) => c.email).join(';');
        const baseUrl = 'https://outlook.office.com/mail/deeplink/compose';
        const parts = [];
        if (toParam) parts.push(`to=${encodeURIComponent(toParam)}`);
        if (ccParam) parts.push(`cc=${encodeURIComponent(ccParam)}`);
        if (subject) parts.push(`subject=${encodeURIComponent(subject)}`);
        if (body) parts.push(`body=${encodeURIComponent(body.substring(0, 1000))}`);
        url = `${baseUrl}?${parts.join('&')}`;
      }

      setWebOutlookUrl(url);
      window.open(url, '_blank');
      setOutlookHelperOpen(true);
      showToast('Opened in Chrome Outlook! Press Ctrl+V to paste the Nexora table.', 'success');
    } catch (err) {
      showToast('Could not open Chrome Outlook tab', 'error');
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

      showToast('Downloaded .eml draft! Opens in Outlook with the table rendered.', 'success');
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
          showToast(`Attached file: ${data.attachment.original_name}`, 'info');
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
  const plannedCount = scheduleData?.plannedToday?.tasks?.length || 0;
  const completedCount = scheduleData?.completedToday?.tasks?.length || 0;
  const pendingCount = Array.isArray(scheduleData?.pending) ? scheduleData.pending.length : 0;
  const blockerCount = Array.isArray(scheduleData?.challenges) ? scheduleData.challenges.length : 0;

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans selection:bg-[#0078d4] selection:text-white transition-colors">
      {/* Top Bar */}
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

      {/* Full-Width Advanced Command Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-4">
        {/* Outlook Connection Banner if disconnected */}
        {!isConnected && (
          <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950 text-[#0078d4] dark:text-sky-400 flex items-center justify-center flex-shrink-0 border border-blue-100 dark:border-blue-900">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white">Real Outlook Account Not Connected</p>
                <p className="text-slate-600 dark:text-slate-400">
                  Connect your Microsoft 365 account to save drafts and dispatch directly.
                </p>
              </div>
            </div>
            <button
              onClick={() => setConnectModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#0078d4] hover:bg-[#106ebe] text-white font-bold whitespace-nowrap shadow-sm transition-colors"
            >
              Connect Real Outlook
            </button>
          </div>
        )}

        {/* Executive KPI / Project Overview Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900 flex items-center justify-center text-[#0078d4] dark:text-sky-400">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Active Project
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {resolveProjectTopicTitle(scheduleData?.topicCategory)} ({scheduleData?.activeDayName || 'Today'})
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
              <ListChecks className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Planned Tasks
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {plannedCount} {plannedCount === 1 ? 'Item' : 'Items'} Scheduled
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-900 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Completed Tasks
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {completedCount} {completedCount === 1 ? 'Item' : 'Items'} Verified
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-100 dark:border-amber-900 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Pending &amp; Blockers
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {pendingCount === 0 && blockerCount === 0
                  ? 'Clear (N/A)'
                  : `${pendingCount} Pending • ${blockerCount} Blockers`}
              </p>
            </div>
          </div>
        </section>

        {/* Executive Quick Command Strip */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-3.5 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickCategory('eod')}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#0078d4] to-indigo-600 hover:from-[#106ebe] hover:to-indigo-700 text-white text-xs font-bold flex items-center space-x-1.5 shadow-sm hover:shadow transition-all"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Nexora Daily EOD</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickCategory('leave')}
              className="px-3.5 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-[#0078d4] dark:text-sky-300 text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <Plane className="w-3.5 h-3.5" />
              <span>Apply for Leave</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickCategory('project')}
              className="px-3.5 py-2 rounded-xl bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Project Proposal</span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickCategory('qa')}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center space-x-1.5 transition-colors"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Sprint QA Sign-Off</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Tone Pill */}
            <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <span className="text-slate-500 dark:text-slate-400 px-2 font-semibold flex items-center">
                <SlidersHorizontal className="w-3 h-3 mr-1" />
                Tone:
              </span>
              {['professional', 'concise', 'executive'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTone(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize transition-all ${
                    tone === t
                      ? 'bg-[#0078d4] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setWeeklyChartInitialTab('chart');
                setWeeklyChartModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center space-x-1.5 transition-colors"
            >
              <BarChart2 className="w-3.5 h-3.5 text-[#0078d4] dark:text-sky-400" />
              <span>Schedule Hub</span>
            </button>

            <button
              type="button"
              onClick={handleSyncInbox}
              disabled={isSyncingInbox}
              className="px-3 py-1.5 rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white font-bold text-xs flex items-center space-x-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncingInbox ? 'animate-spin' : ''}`} />
              <span>{isSyncingInbox ? 'Syncing...' : 'Sync Outlook'}</span>
            </button>
          </div>
        </section>

        {/* Main Split Studio: Left Voice/AI Chat Box + Right Live Nexora EOD Table & Dispatch */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Voice & AI EOD Chat Box */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <VoiceChatBox
              onAnalyzeInput={handleVoiceOrChatAnalyze}
              chatMessages={chatMessages}
              onClearChat={() => setChatMessages([])}
              isGenerating={isGenerating}
              hasActiveEOD={isEODTable}
            />
          </div>

          {/* RIGHT: Live Nexora Table Preview, Recipients & Outlook Dispatch */}
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-lg shadow-slate-200/50 dark:shadow-black/30 overflow-hidden transition-colors">
              {/* Studio Header & Sub-tabs */}
              <div className="px-5 py-3.5 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('composer')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                      workspaceTab === 'composer'
                        ? 'bg-[#0078d4] text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>Nexora EOD Table &amp; Draft</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWorkspaceTab('recipients')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all ${
                      workspaceTab === 'recipients'
                        ? 'bg-[#0078d4] text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      Recipients ({selectedTo.length} TO / {selectedCc.length} CC)
                    </span>
                  </button>
                </div>

                {workspaceTab === 'composer' && isEODTable && (
                  <div className="flex items-center space-x-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewMode('table')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        viewMode === 'table'
                          ? 'bg-[#0078d4] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Table View
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('text')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        viewMode === 'text'
                          ? 'bg-[#0078d4] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Plain Text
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
                <div className="p-5 space-y-4">
                  {/* Compact TO / CC Strip */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        <span className="font-bold text-slate-600 dark:text-slate-400 w-8">TO:</span>
                        {selectedTo.length === 0 ? (
                          <span className="text-slate-400 italic">None selected</span>
                        ) : (
                          selectedTo.map((c) => (
                            <span
                              key={c.id}
                              className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-blue-100/80 dark:bg-blue-950/70 text-[#005a9e] dark:text-sky-300 font-semibold border border-blue-200 dark:border-blue-800"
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
                          ))
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setWorkspaceTab('recipients')}
                        className="text-[11px] font-bold text-[#0078d4] dark:text-sky-400 hover:underline whitespace-nowrap"
                      >
                        Edit Recipients
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-500 dark:text-slate-400 w-8">CC:</span>
                      {selectedCc.length === 0 ? (
                        <span className="text-slate-400 italic">None</span>
                      ) : (
                        selectedCc.map((c) => (
                          <span
                            key={c.id}
                            className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium border border-slate-300 dark:border-slate-700"
                          >
                            <span>{c.name}</span>
                            <button
                              type="button"
                              onClick={() => setSelectedCc((prev) => prev.filter((x) => x.id !== c.id))}
                              className="hover:text-rose-600"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Subject Line Input */}
                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Subject Line:
                    </label>
                    <input
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Email subject..."
                      className="w-full bg-slate-50/70 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-950 focus:border-[#0078d4] dark:focus:border-sky-500 focus:ring-2 focus:ring-[#0078d4]/15 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none transition-all"
                    />
                  </div>

                  {/* Table View or Plain Text Body */}
                  {isEODTable && viewMode === 'table' && scheduleData ? (
                    <EODTablePreview
                      scheduleData={scheduleData}
                      user={currentUser}
                      onUpdateSchedule={handleInlineScheduleEdit}
                    />
                  ) : (
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Email Body:
                      </label>
                      <textarea
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        rows={13}
                        placeholder="Speak into the Voice Chat Box on the left or write your draft here..."
                        className="w-full bg-slate-50/70 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:bg-white dark:focus:bg-slate-950 focus:border-[#0078d4] dark:focus:border-sky-500 focus:ring-2 focus:ring-[#0078d4]/15 rounded-xl p-4 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none resize-y font-sans leading-relaxed"
                      />
                    </div>
                  )}

                  {/* Attachments & Clear */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center space-x-1.5 transition-colors">
                        <Paperclip className="w-3.5 h-3.5 text-[#0078d4] dark:text-sky-400" />
                        <span>Attach File</span>
                        <input type="file" onChange={handleFileUpload} className="hidden" />
                      </label>

                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
                        >
                          <span className="truncate max-w-[140px]">{att.original_name}</span>
                          <button
                            type="button"
                            onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors flex items-center space-x-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Draft</span>
                    </button>
                  </div>

                  {/* Two-Tier Dispatch Action Bar */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleOpenInChromeOutlook}
                        className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/70 border-2 border-[#0078d4] dark:border-sky-500 text-xs font-bold text-[#0078d4] dark:text-sky-300 transition-all shadow-sm"
                        title="Opens Chrome Outlook and copies Nexora table for Ctrl+V"
                      >
                        <Globe className="w-4 h-4" />
                        <span>Open Web Outlook (Auto-Copy Table)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSendDirect}
                        disabled={isSending || selectedTo.length === 0}
                        className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0078d4] to-indigo-600 hover:from-[#106ebe] hover:to-indigo-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
                      >
                        <Send className="w-4 h-4" />
                        <span>{isSending ? 'Sending via Outlook...' : 'Send Directly Now'}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <button
                        type="button"
                        onClick={handleSaveDraft}
                        disabled={isSavingDraft || (!subject && !body)}
                        className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-200 transition-all disabled:opacity-50"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0078d4] dark:text-sky-400" />
                        <span>{isSavingDraft ? 'Saving...' : 'Save to Drafts'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setScheduleModalOpen(true)}
                        disabled={selectedTo.length === 0}
                        className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-800 text-xs font-bold text-amber-950 dark:text-amber-200 transition-all disabled:opacity-50"
                      >
                        <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Schedule Timer</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadEmlDraft}
                        className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-400 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 transition-all"
                        title="Download .eml file with HTML table"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>Download .eml Draft</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>

      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md">
          <div
            className={`p-4 rounded-xl shadow-2xl border flex items-start space-x-3 bg-white dark:bg-slate-900 ${
              toast.type === 'success'
                ? 'border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : toast.type === 'error'
                ? 'border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                : 'border-blue-300 dark:border-blue-800 text-blue-900 dark:text-blue-200'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />}
            {toast.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />}
            {toast.type === 'info' && <Globe className="w-5 h-5 text-[#0078d4] dark:text-sky-400 flex-shrink-0 mt-0.5" />}

            <div className="flex-1 pr-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">{toast.message}</p>
              {toast.subtitle && <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">{toast.subtitle}</p>}
            </div>

            <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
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
          showToast(`Logged in to Real Outlook as ${user.outlook_email}`, 'success');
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
          showToast('Scheduled email dispatched immediately!', 'success');
        }}
        onRefresh={refreshMailbox}
      />

      <WeeklyTaskChartModal
        isOpen={weeklyChartModalOpen}
        onClose={() => setWeeklyChartModalOpen(false)}
        onSelectDayForEOD={handleSelectDayForEOD}
        onScheduleUpdated={handleScheduleUpdated}
        currentActiveDay={scheduleData?.activeDayNumber || 5}
        initialTab={weeklyChartInitialTab}
      />

      <OutlookHelperModal
        isOpen={outlookHelperOpen}
        onClose={() => setOutlookHelperOpen(false)}
        subject={subject}
        toRecipients={selectedTo}
        ccRecipients={selectedCc}
        htmlContent={htmlBody}
        plainTextContent={body}
        webOutlookUrl={webOutlookUrl}
      />
    </div>
  );
}
