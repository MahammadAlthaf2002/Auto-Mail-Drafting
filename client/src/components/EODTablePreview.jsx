import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Edit3,
  Plus,
  Trash2,
  Save
} from 'lucide-react';
import { resolveProjectTopicTitle } from '../services/clientEmailService';

export default function EODTablePreview({
  scheduleData,
  user,
  onUpdateSchedule
}) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  if (!scheduleData) return null;

  const {
    technology = 'Web Development',
    plannedToday,
    completedToday,
    pending,
    plannedNextDay,
    challenges,
    dayName,
    activeDayName
  } = scheduleData;

  const plannedTodayTopics = plannedToday?.topics || plannedToday?.react || [];
  const plannedTodayTasks = plannedToday?.tasks || [];
  const topicTitle = resolveProjectTopicTitle(scheduleData.topicCategory);

  const completedTodayTopics = completedToday?.topics || completedToday?.react || [];
  const completedTodayTasks = completedToday?.tasks || [];

  const nextDayTopics = plannedNextDay?.topics || plannedNextDay?.react || [];
  const nextDayTasks = plannedNextDay?.tasks || [];
  const nextDayTopicTitle = resolveProjectTopicTitle(
    plannedNextDay?.topicCategory || topicTitle
  );
  const isNextDayNA =
    plannedNextDay?.isNA || (!nextDayTopics.length && !nextDayTasks.length);

  const handleCopyRichTable = async () => {
    try {
      const container = document.getElementById('eod-table-container');
      if (!container) return;

      const html = container.innerHTML;
      const plainText = container.innerText;

      if (navigator.clipboard && window.ClipboardItem) {
        const htmlBlob = new Blob([html], { type: 'text/html' });
        const textBlob = new Blob([plainText], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob
          })
        ]);
      } else {
        await navigator.clipboard.writeText(plainText);
      }

      setCopied(true);
      setTimeout(() => setCopied(false), 5000);
    } catch (err) {
      console.warn('Clipboard copy error:', err);
    }
  };

  const emitChange = (updated) => {
    if (onUpdateSchedule) {
      onUpdateSchedule(updated);
    }
  };

  const updateListField = (section, subKey, newList) => {
    const clone = JSON.parse(JSON.stringify(scheduleData));
    if (section === 'pending' || section === 'challenges') {
      clone[section] = newList.length > 0 ? newList : 'N/A';
    } else if (section === 'plannedNextDay') {
      clone.plannedNextDay = clone.plannedNextDay || {
        isNA: false,
        topicCategory: topicTitle,
        topics: [],
        tasks: [],
        react: []
      };
      clone.plannedNextDay[subKey] = newList;
      if (subKey === 'topics') clone.plannedNextDay.react = newList;
      clone.plannedNextDay.isNA =
        clone.plannedNextDay.topics.length === 0 &&
        clone.plannedNextDay.tasks.length === 0;
    } else {
      clone[section][subKey] = newList;
      if (subKey === 'topics') clone[section].react = newList;
    }
    emitChange(clone);
  };

  const renderEditableList = (items, section, subKey, placeholder) => {
    const list = Array.isArray(items) ? items : [];
    return (
      <div className="space-y-1.5">
        {list.map((item, idx) => (
          <div key={idx} className="flex items-center space-x-1.5">
            <input
              type="text"
              value={item}
              onChange={(e) => {
                const next = [...list];
                next[idx] = e.target.value;
                updateListField(section, subKey, next);
              }}
              className="flex-1 bg-slate-50 border border-slate-300 rounded-md px-2.5 py-1 text-xs text-slate-900 focus:outline-none focus:border-[#0078d4]"
            />
            <button
              type="button"
              onClick={() => {
                const next = list.filter((_, i) => i !== idx);
                updateListField(section, subKey, next);
              }}
              className="p-1 text-slate-400 hover:text-rose-600 rounded"
              title="Remove point"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => updateListField(section, subKey, [...list, placeholder])}
          className="inline-flex items-center space-x-1 text-[11px] font-bold text-[#0078d4] hover:text-[#106ebe] pt-1"
        >
          <Plus className="w-3 h-3" />
          <span>Add Point</span>
        </button>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 sm:p-5 shadow-sm space-y-4 text-slate-800 dark:text-slate-100 font-sans">
      {/* Table Title Badge & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
        <div className="flex items-center space-x-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#0078d4] dark:text-sky-400">
            {topicTitle} EOD Task Table ({dayName || activeDayName || 'Today'})
          </span>
        </div>

        <div className="flex items-center space-x-2">
          {onUpdateSchedule && (
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 border ${
                isEditing
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600'
              }`}
            >
              {isEditing ? (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Done Editing</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5 text-[#0078d4] dark:text-sky-400" />
                  <span>Edit Table</span>
                </>
              )}
            </button>
          )}

          {!isEditing && (
            <button
              type="button"
              onClick={handleCopyRichTable}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 shadow-sm ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#0078d4] hover:bg-[#106ebe] text-white'
              }`}
              title="Copies rich HTML table with borders so you can press Ctrl+V in Chrome Outlook"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? '✓ Table Copied (Ctrl+V in Outlook)' : 'Copy Table for Outlook'}</span>
            </button>
          )}
        </div>
      </div>

      {copied && (
        <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 font-semibold flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          <span>
            Table copied to clipboard! Switch to Chrome Outlook and press <strong>Ctrl+V</strong> to paste the exact bordered table.
          </span>
        </div>
      )}

      {isEditing ? (
        <div className="space-y-4 text-xs text-slate-900 bg-white rounded-xl p-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Technology</label>
              <input
                type="text"
                value={technology}
                onChange={(e) => {
                  const clone = JSON.parse(JSON.stringify(scheduleData));
                  clone.technology = e.target.value;
                  emitChange(clone);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0078d4]"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Project / Company Label (1. ...)</label>
              <input
                type="text"
                value={topicTitle}
                onChange={(e) => {
                  const clone = JSON.parse(JSON.stringify(scheduleData));
                  clone.topicCategory = e.target.value || 'Nexora';
                  clone.nextDayTopicCategory = e.target.value || 'Nexora';
                  if (clone.plannedNextDay) clone.plannedNextDay.topicCategory = e.target.value || 'Nexora';
                  emitChange(clone);
                }}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0078d4]"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900">Planned Tasks (Today)</h4>
            <div>
              <p className="font-semibold text-[#0078d4] mb-1">1. {topicTitle}:</p>
              {renderEditableList(plannedTodayTopics, 'plannedToday', 'topics', 'New Nexora module point')}
            </div>
            <div>
              <p className="font-semibold text-[#0078d4] mb-1">2.Tasks:</p>
              {renderEditableList(plannedTodayTasks, 'plannedToday', 'tasks', 'New planned task')}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900">Completed Tasks (Today)</h4>
            <div>
              <p className="font-semibold text-emerald-700 mb-1">1. {topicTitle}:</p>
              {renderEditableList(completedTodayTopics, 'completedToday', 'topics', 'Completed Nexora point')}
            </div>
            <div>
              <p className="font-semibold text-emerald-700 mb-1">2.Tasks:</p>
              {renderEditableList(completedTodayTasks, 'completedToday', 'tasks', 'Completed task point')}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-900">Pending Tasks</h4>
              {renderEditableList(Array.isArray(pending) ? pending : [], 'pending', null, 'Pending task item')}
            </div>
            <div className="p-3 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-slate-900">Challenges / Blockers</h4>
              {renderEditableList(Array.isArray(challenges) ? challenges : [], 'challenges', null, 'Blocker or challenge')}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-900">Planned Tasks (Next Day)</h4>
              <button
                type="button"
                onClick={() => {
                  const clone = JSON.parse(JSON.stringify(scheduleData));
                  if (isNextDayNA) {
                    clone.plannedNextDay = {
                      isNA: false,
                      topicCategory: topicTitle,
                      topics: ['Continue Nexora module implementation'],
                      tasks: ['Complete assigned Nexora sprint task'],
                      react: ['Continue Nexora module implementation']
                    };
                  } else {
                    clone.plannedNextDay = { isNA: true, topicCategory: topicTitle, topics: [], tasks: [], react: [] };
                  }
                  emitChange(clone);
                }}
                className="text-[11px] font-bold text-[#0078d4] hover:underline"
              >
                {isNextDayNA ? '+ Add Next Day Plan' : 'Set to N/A'}
              </button>
            </div>
            {!isNextDayNA && (
              <>
                <div>
                  <p className="font-semibold text-indigo-700 mb-1">1. {nextDayTopicTitle}:</p>
                  {renderEditableList(nextDayTopics, 'plannedNextDay', 'topics', 'Next day Nexora item')}
                </div>
                <div>
                  <p className="font-semibold text-indigo-700 mb-1">2.Tasks:</p>
                  {renderEditableList(nextDayTasks, 'plannedNextDay', 'tasks', 'Next day task')}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div id="eod-table-container" className="space-y-4 bg-white text-slate-900 p-4 rounded-xl border border-slate-200">
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
            <p className="font-semibold text-slate-900">Hi Nafisa Khanam Pathan mam and Prasanna Gunji Mam,</p>
            <p className="mt-1">Good evening,</p>
            <p className="mt-1 text-slate-600">Please find below the task summary for today</p>
          </div>

          <div className="overflow-x-auto rounded-lg">
            <table
              border="1"
              bordercolor="#000000"
              cellPadding="10"
              cellSpacing="0"
              className="w-full min-w-[520px] text-xs text-left"
              style={{
                borderCollapse: 'collapse',
                width: '100%',
                border: '1.5px solid #000000',
                fontFamily: 'Calibri, Segoe UI, Arial, sans-serif',
                color: '#000000'
              }}
            >
              <tbody>
                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      width: '32%',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Technology
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      width: '68%',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    {technology}
                  </td>
                </tr>

                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Planned Tasks (Today)
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      color: '#000000'
                    }}
                  >
                    <div style={{ marginBottom: '8px' }}>
                      <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>
                        1. {topicTitle}:
                      </p>
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {plannedTodayTopics.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>2.Tasks:</p>
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {plannedTodayTasks.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </td>
                </tr>

                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Completed Tasks (Today)
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      color: '#000000'
                    }}
                  >
                    <div style={{ marginBottom: '8px' }}>
                      <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>
                        1. {topicTitle}:
                      </p>
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {completedTodayTopics.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>2.Tasks:</p>
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {completedTodayTasks.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </td>
                </tr>

                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Pending Tasks
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      textAlign: Array.isArray(pending) && pending.length > 0 ? 'left' : 'center',
                      fontWeight: Array.isArray(pending) && pending.length > 0 ? 'normal' : '500',
                      verticalAlign: 'middle'
                    }}
                  >
                    {Array.isArray(pending) && pending.length > 0 ? (
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {pending.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', color: '#000000' }}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <span>N/A</span>
                    )}
                  </td>
                </tr>

                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Planned Tasks (Next Day)
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      textAlign: isNextDayNA ? 'center' : 'left',
                      fontWeight: isNextDayNA ? '500' : 'normal',
                      verticalAlign: 'middle'
                    }}
                  >
                    {isNextDayNA ? (
                      <span>N/A</span>
                    ) : (
                      <>
                        <div style={{ marginBottom: '8px' }}>
                          <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>
                            1. {nextDayTopicTitle}:
                          </p>
                          <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                            {nextDayTopics.map((item, idx) => (
                              <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div style={{ marginTop: '8px' }}>
                          <p style={{ fontWeight: 'bold', color: '#000000', margin: '0 0 4px 0' }}>2.Tasks:</p>
                          <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                            {nextDayTasks.map((item, idx) => (
                              <li key={idx} style={{ marginBottom: '4px', lineHeight: '1.5', color: '#000000' }}>
                                {item}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </>
                    )}
                  </td>
                </tr>

                <tr style={{ border: '1.5px solid #000000' }}>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      fontWeight: 'bold',
                      textAlign: 'center',
                      backgroundColor: '#f2f2f2',
                      color: '#000000',
                      verticalAlign: 'middle'
                    }}
                  >
                    Challenges / Blockers if any
                  </td>
                  <td
                    style={{
                      border: '1.5px solid #000000',
                      padding: '12px',
                      backgroundColor: '#ffffff',
                      color: '#000000',
                      textAlign: Array.isArray(challenges) && challenges.length > 0 ? 'left' : 'center',
                      fontWeight: Array.isArray(challenges) && challenges.length > 0 ? 'normal' : '500',
                      verticalAlign: 'middle'
                    }}
                  >
                    {Array.isArray(challenges) && challenges.length > 0 ? (
                      <ul style={{ margin: '0 0 0 18px', padding: 0, listStyleType: 'disc', color: '#000000' }}>
                        {challenges.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '4px', color: '#000000' }}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <span>N/A</span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
