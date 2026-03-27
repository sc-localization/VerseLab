import React from 'react';
import { Typography, Divider, Tag, Spin } from 'antd';
import { observer } from 'mobx-react-lite';
import { useQuery } from '@tanstack/react-query';
import api from '../../api/client';
import type { TaskListItem, Project, GlossaryTerm } from '../../types/api';
import {
  isNERTaskData,
  isTranslationTaskData,
  getTaskText,
} from '../../types/api';
import { ProjectTypes } from '../../types';
import type { GlobalToken } from 'antd';

interface TranslationMemoryMatch {
  source: string;
  result: Record<string, string>;
  score: number;
}

interface Props {
  task: TaskListItem;
  project: Project;
  themeToken: GlobalToken;
}

function parseIniKey(key: string): string {
  return key.replace(/_/g, ' > ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const ContextPanel: React.FC<Props> = observer(
  ({ task, project, themeToken }) => {
    const iniKey = isNERTaskData(task.data)
      ? ((task.data as { original_id?: string }).original_id ?? null)
      : isTranslationTaskData(task.data)
        ? task.data.key
        : null;

    const { data: glossary = [] } = useQuery<GlossaryTerm[]>({
      queryKey: ['glossary', project.id],
      queryFn: () =>
        api
          .get(`/projects/${String(project.id)}/glossary`)
          .then((r) => r.data as GlossaryTerm[]),
      staleTime: 60_000,
    });

    const sourceText = getTaskText(task.data);

    // Translation memory - fuzzy search similar approved translations
    const { data: tmMatches = [], isLoading: tmLoading } = useQuery<
      TranslationMemoryMatch[]
    >({
      queryKey: ['translation-memory', project.id, sourceText.slice(0, 50)],
      queryFn: () =>
        api
          .get(`/projects/${String(project.id)}/translation-memory`, {
            params: { query: sourceText.slice(0, 100), limit: 5 },
          })
          .then((r) => r.data as TranslationMemoryMatch[]),
      enabled: !!sourceText && project.type === ProjectTypes.TRANSLATION,
      staleTime: 120_000,
    });

    const matchedTerms = glossary.filter((g) =>
      sourceText.toLowerCase().includes(g.source_term.toLowerCase())
    );

    return (
      <div
        style={{
          width: 280,
          minWidth: 240,
          height: '100%',
          borderLeft: `1px solid ${themeToken.colorBorderSecondary}`,
          background: themeToken.colorBgContainer,
          overflow: 'auto',
          padding: 16,
        }}
      >
        {/* INI Key */}
        {iniKey && (
          <>
            <Typography.Text
              type="secondary"
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              Key
            </Typography.Text>

            <div style={{ marginBottom: 4 }}>
              <Typography.Text
                code
                style={{ fontSize: 12, wordBreak: 'break-all' }}
              >
                {iniKey}
              </Typography.Text>
            </div>

            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              {parseIniKey(iniKey)}
            </Typography.Text>

            <Divider style={{ margin: '12px 0' }} />
          </>
        )}

        {/* Glossary matches */}
        <Typography.Text
          type="secondary"
          style={{
            fontSize: 11,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
          }}
        >
          Glossary
        </Typography.Text>

        <div style={{ marginTop: 8, marginBottom: 12 }}>
          {matchedTerms.length === 0 ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              No matching terms
            </Typography.Text>
          ) : (
            matchedTerms.map((term) => (
              <div
                key={term.id}
                style={{
                  padding: '6px 8px',
                  marginBottom: 4,
                  borderRadius: 6,
                  background: themeToken.colorBgTextHover,
                }}
              >
                <Typography.Text strong style={{ fontSize: 12 }}>
                  {term.source_term}
                </Typography.Text>
                {Object.entries(term.translations).map(([lang, trans]) => (
                  <div key={lang}>
                    <Tag
                      style={{
                        fontSize: 10,
                        padding: '0 4px',
                        margin: '2px 4px 2px 0',
                      }}
                    >
                      {lang}
                    </Tag>

                    <Typography.Text style={{ fontSize: 12 }}>
                      {trans}
                    </Typography.Text>
                  </div>
                ))}

                {term.notes && (
                  <Typography.Text
                    type="secondary"
                    style={{ fontSize: 11, display: 'block', marginTop: 2 }}
                  >
                    {term.notes}
                  </Typography.Text>
                )}
              </div>
            ))
          )}
        </div>

        {/* Translation Memory */}
        {project.type === ProjectTypes.TRANSLATION && (
          <>
            <Divider style={{ margin: '12px 0' }} />

            <Typography.Text
              type="secondary"
              style={{
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: 0.5,
              }}
            >
              Translation Memory
            </Typography.Text>

            <div style={{ marginTop: 8, marginBottom: 12 }}>
              {tmLoading ? (
                <Spin size="small" />
              ) : tmMatches.length === 0 ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  No similar translations
                </Typography.Text>
              ) : (
                tmMatches.map((match, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '6px 8px',
                      marginBottom: 4,
                      borderRadius: 6,
                      background: themeToken.colorBgTextHover,
                    }}
                  >
                    <Typography.Text
                      type="secondary"
                      style={{
                        fontSize: 11,
                        display: 'block',
                        marginBottom: 2,
                      }}
                    >
                      {match.source.slice(0, 80)}
                      {match.source.length > 80 ? '...' : ''}
                    </Typography.Text>

                    {Object.entries(match.result).map(([lang, text]) => (
                      <div key={lang}>
                        <Tag
                          style={{
                            fontSize: 10,
                            padding: '0 4px',
                            margin: '2px 4px 2px 0',
                          }}
                        >
                          {lang}
                        </Tag>

                        <Typography.Text style={{ fontSize: 12 }}>
                          {text}
                        </Typography.Text>
                      </div>
                    ))}

                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 10, display: 'block', marginTop: 2 }}
                    >
                      Match: {Math.round(match.score * 100)}%
                    </Typography.Text>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        <Divider style={{ margin: '12px 0' }} />

        {/* Task metadata */}
        <Typography.Text
          type="secondary"
          style={{
            fontSize: 11,
            textTransform: 'uppercase',
            letterSpacing: 0.5,
          }}
        >
          Task Info
        </Typography.Text>

        <div style={{ marginTop: 8 }}>
          <div style={{ marginBottom: 4 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              ID:{' '}
            </Typography.Text>

            <Typography.Text style={{ fontSize: 12 }}>
              #{task.id}
            </Typography.Text>
          </div>

          <div style={{ marginBottom: 4 }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Annotations:{' '}
            </Typography.Text>
            <Typography.Text style={{ fontSize: 12 }}>
              {task.annotation_count}
            </Typography.Text>
          </div>
          <div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Final:{' '}
            </Typography.Text>

            <Tag
              color={task.has_final ? 'success' : 'default'}
              style={{ fontSize: 11 }}
            >
              {task.has_final ? 'Yes' : 'No'}
            </Tag>
          </div>
        </div>
      </div>
    );
  }
);

export default ContextPanel;
