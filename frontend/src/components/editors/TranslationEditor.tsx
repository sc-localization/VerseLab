import { useState, useEffect, useMemo } from 'react';
import { Typography, Tabs, Button, Input, Space, Tooltip, Tag } from 'antd';
import { SendOutlined, CopyOutlined, ForwardOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type {
  TranslationAnnotationResult,
  Task,
  ProjectConfig,
  GlossaryTerm,
} from '../../types/api';

interface Props {
  task: Task;
  config: ProjectConfig;
  onSubmit: (result: TranslationAnnotationResult) => void;
}

const TranslationEditor: React.FC<Props> = ({ task, config, onSubmit }) => {
  const targetLangs = useMemo(
    () => config?.target_languages || [],
    [config?.target_languages]
  );
  const [activeTab, setActiveTab] = useState(targetLangs[0]);
  const [translations, setTranslations] = useState<Record<string, string>>({});

  const sourceText = 'source' in task.data ? (task.data as { source: string }).source : '';
  const iniKey = 'key' in task.data ? (task.data as { key: string }).key : '';

  // Fetch glossary
  const { data: glossary = [] } = useQuery<GlossaryTerm[]>({
    queryKey: ['glossary', task.project_id],
    queryFn: () => api.get(`/api/projects/${task.project_id}/glossary`).then((r) => r.data),
    staleTime: 60_000,
  });

  const matchedTerms = useMemo(
    () => glossary.filter((g) => sourceText.toLowerCase().includes(g.source_term.toLowerCase())),
    [glossary, sourceText]
  );

  useEffect(() => {
    const initial: Record<string, string> = {};
    targetLangs.forEach((lang) => (initial[lang] = ''));
    setTranslations(initial);
  }, [task, targetLangs]);

  const handleTextChange = (text: string) => {
    setTranslations((prev) => ({ ...prev, [activeTab]: text }));
  };

  const handleCopySource = () => {
    setTranslations((prev) => ({ ...prev, [activeTab]: sourceText }));
  };

  const handleInsertTerm = (term: GlossaryTerm) => {
    const translation = term.translations[activeTab] || Object.values(term.translations)[0] || term.source_term;
    setTranslations((prev) => ({
      ...prev,
      [activeTab]: (prev[activeTab] || '') + translation,
    }));
  };

  const currentText = translations[activeTab] || '';
  const sourceWordCount = sourceText.split(/\s+/).filter(Boolean).length;
  const targetWordCount = currentText.split(/\s+/).filter(Boolean).length;

  // Highlight glossary terms in source text
  const renderSourceText = () => {
    if (matchedTerms.length === 0) {
      return (
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', fontSize: '1.05rem', lineHeight: 1.8, margin: 0 }}>
          {sourceText}
        </Typography.Paragraph>
      );
    }

    // Sort terms by length (longest first) to avoid partial matches
    const sortedTerms = [...matchedTerms].sort((a, b) => b.source_term.length - a.source_term.length);

    // Simple split approach
    const regex = new RegExp(
      `(${sortedTerms.map((t) => t.source_term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
      'gi'
    );
    const segments = sourceText.split(regex);

    return (
      <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', fontSize: '1.05rem', lineHeight: 1.8, margin: 0 }}>
        {segments.map((seg, i) => {
          const matchedTerm = sortedTerms.find(
            (t) => t.source_term.toLowerCase() === seg.toLowerCase()
          );
          if (matchedTerm) {
            return (
              <Tooltip
                key={i}
                title={
                  <div>
                    {Object.entries(matchedTerm.translations).map(([lang, trans]) => (
                      <div key={lang}>
                        <strong>{lang}:</strong> {trans}
                      </div>
                    ))}
                    {matchedTerm.notes && <div style={{ marginTop: 4, opacity: 0.8 }}>{matchedTerm.notes}</div>}
                    <div style={{ marginTop: 4, fontSize: 11, opacity: 0.6 }}>Click to insert</div>
                  </div>
                }
              >
                <span
                  onClick={() => handleInsertTerm(matchedTerm)}
                  style={{
                    backgroundColor: 'rgba(59, 130, 246, 0.15)',
                    borderBottom: '2px dotted #3b82f6',
                    cursor: 'pointer',
                    padding: '1px 2px',
                    borderRadius: 2,
                  }}
                >
                  {seg}
                </span>
              </Tooltip>
            );
          }
          return <span key={i}>{seg}</span>;
        })}
      </Typography.Paragraph>
    );
  };

  return (
    <div style={{ display: 'flex', height: '100%' }}>
      {/* Source panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--ant-color-border)' }}>
        <div
          style={{
            padding: '8px 16px',
            borderBottom: '1px solid var(--ant-color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Space>
            <Typography.Text strong style={{ fontSize: 13 }}>
              SOURCE ({config?.source_language || 'en'})
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {sourceWordCount} words
            </Typography.Text>
          </Space>
        </div>
        {iniKey && (
          <div style={{ padding: '6px 16px', borderBottom: '1px solid var(--ant-color-border)', background: 'var(--ant-color-bg-text-hover)' }}>
            <Typography.Text code style={{ fontSize: 11, wordBreak: 'break-all' }}>
              {iniKey}
            </Typography.Text>
          </div>
        )}
        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          {renderSourceText()}
        </div>

        {/* Glossary terms bar */}
        {matchedTerms.length > 0 && (
          <div
            style={{
              padding: '6px 16px',
              borderTop: '1px solid var(--ant-color-border)',
              display: 'flex',
              gap: 4,
              flexWrap: 'wrap',
            }}
          >
            {matchedTerms.map((term) => (
              <Tag
                key={term.id}
                color="blue"
                style={{ cursor: 'pointer', fontSize: 11 }}
                onClick={() => handleInsertTerm(term)}
              >
                {term.source_term}
              </Tag>
            ))}
          </div>
        )}
      </div>

      {/* Target panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          style={{ padding: '0 16px' }}
          items={targetLangs.map((lang) => ({
            key: lang,
            label: lang.toUpperCase(),
          }))}
          tabBarExtraContent={
            <Tooltip title="Copy source text">
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={handleCopySource}
              />
            </Tooltip>
          }
        />

        <div style={{ flex: 1, padding: '0 16px 16px' }}>
          <Input.TextArea
            value={currentText}
            onChange={(e) => handleTextChange(e.target.value)}
            placeholder={`Enter translation for ${activeTab}...`}
            style={{
              height: '100%',
              resize: 'none',
              fontSize: '1.05rem',
            }}
            autoSize={false}
          />
        </div>

        <div
          style={{
            padding: '10px 16px',
            borderTop: '1px solid var(--ant-color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Space>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {targetWordCount} words
            </Typography.Text>
          </Space>
          <Space>
            <Button
              size="small"
              icon={<ForwardOutlined />}
              onClick={() => onSubmit({})}
            >
              Skip
            </Button>
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={() => onSubmit(translations)}
            >
              Submit
            </Button>
          </Space>
        </div>
      </div>
    </div>
  );
};

export default TranslationEditor;
