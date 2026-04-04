import { useState } from 'react';
import { useParams } from 'react-router';
import {
  Typography,
  Card,
  Button,
  Table,
  Space,
  Modal,
  Form,
  Input,
  Tag,
  Popconfirm,
  App,
} from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../api/client';
import type { GlossaryTerm } from '../types/api';

const ProjectGlossary: React.FC = observer(() => {
  const { projectId } = useParams();
  const { notification } = App.useApp();
  const queryClient = useQueryClient();

  const [glossaryForm] = Form.useForm();
  const [glossaryModalOpen, setGlossaryModalOpen] = useState(false);
  const [editingTerm, setEditingTerm] = useState<GlossaryTerm | null>(null);

  const { data: glossary = [] } = useQuery<GlossaryTerm[]>({
    queryKey: ['glossary', projectId],
    queryFn: () =>
      api
        .get<GlossaryTerm[]>(`/projects/${String(projectId)}/glossary`)
        .then((r) => r.data),
    enabled: !!projectId,
  });

  const handleSaveGlossaryTerm = async (values: {
    source_term: string;
    translations: string;
    notes?: string;
  }) => {
    const translationsMap: Record<string, string> = {};
    (values.translations || '').split('\n').forEach((line: string) => {
      const [lang, ...rest] = line.split(':');

      if (lang && rest.length > 0)
        translationsMap[lang.trim()] = rest.join(':').trim();
    });

    try {
      if (editingTerm) {
        await api.patch(
          `/projects/${String(projectId)}/glossary/${String(editingTerm.id)}`,
          {
            translations: translationsMap,
            notes: values.notes ?? null,
          }
        );
      } else {
        await api.post(`/projects/${String(projectId)}/glossary`, {
          source_term: values.source_term,
          translations: translationsMap,
          notes: values.notes ?? null,
        });
      }
      setGlossaryModalOpen(false);
      setEditingTerm(null);
      glossaryForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['glossary', projectId] });
    } catch {
      notification.error({ message: 'Failed to save glossary term' });
    }
  };

  const handleDeleteGlossaryTerm = async (termId: number) => {
    try {
      await api.delete(
        `/projects/${String(projectId)}/glossary/${String(termId)}`
      );
      void queryClient.invalidateQueries({ queryKey: ['glossary', projectId] });
    } catch {
      notification.error({ message: 'Failed to delete term' });
    }
  };

  return (
    <div style={{ padding: 24 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Typography.Title level={4} style={{ margin: 0 }}>
          Glossary
        </Typography.Title>

        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingTerm(null);
            glossaryForm.resetFields();
            setGlossaryModalOpen(true);
          }}
        >
          Add Term
        </Button>
      </div>

      <Card>
        <Typography.Text
          type="secondary"
          style={{ display: 'block', marginBottom: 12 }}
        >
          {glossary.length} term{glossary.length !== 1 ? 's' : ''}
        </Typography.Text>

        <Table
          dataSource={glossary}
          rowKey="id"
          pagination={false}
          size="small"
          columns={[
            {
              title: 'Source Term',
              dataIndex: 'source_term',
              render: (v: string) => (
                <Typography.Text strong>{v}</Typography.Text>
              ),
            },
            {
              title: 'Translations',
              dataIndex: 'translations',
              render: (t: Record<string, string>) => (
                <Space size={2} wrap>
                  {Object.entries(t).map(([lang, trans]) => (
                    <span key={lang}>
                      <Tag
                        style={{ fontSize: 10, padding: '0 4px', margin: 0 }}
                      >
                        {lang}
                      </Tag>
                      <Typography.Text style={{ fontSize: 12 }}>
                        {trans}
                      </Typography.Text>
                    </span>
                  ))}
                </Space>
              ),
            },
            {
              title: 'Notes',
              dataIndex: 'notes',
              render: (v: string | null) => v ?? '\u2014',
            },
            {
              title: '',
              width: 80,
              render: (_value: string | undefined, record: GlossaryTerm) => (
                <Space>
                  <Button
                    type="text"
                    size="small"
                    onClick={() => {
                      setEditingTerm(record);
                      glossaryForm.setFieldsValue({
                        source_term: record.source_term,
                        translations: Object.entries(record.translations)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join('\n'),
                        notes: record.notes,
                      });
                      setGlossaryModalOpen(true);
                    }}
                  >
                    Edit
                  </Button>
                  <Popconfirm
                    title="Delete term?"
                    onConfirm={() => void handleDeleteGlossaryTerm(record.id)}
                  >
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                    />
                  </Popconfirm>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={editingTerm ? 'Edit Term' : 'Add Term'}
        open={glossaryModalOpen}
        onCancel={() => {
          setGlossaryModalOpen(false);
          setEditingTerm(null);
        }}
        onOk={() => glossaryForm.submit()}
      >
        <Form
          form={glossaryForm}
          layout="vertical"
          onFinish={(values: {
            source_term: string;
            translations: string;
            notes?: string;
          }) => void handleSaveGlossaryTerm(values)}
        >
          <Form.Item
            name="source_term"
            label="Source Term"
            rules={[{ required: true }]}
          >
            <Input
              placeholder="e.g., Hurston Dynamics"
              disabled={!!editingTerm}
            />
          </Form.Item>

          <Form.Item
            name="translations"
            label="Translations (one per line: lang: text)"
          >
            <Input.TextArea
              placeholder="ru: Херстон Дайнамикс&#10;de: Hurston Dynamics"
              rows={3}
            />
          </Form.Item>

          <Form.Item name="notes" label="Notes">
            <Input placeholder="Context or usage notes" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
});

export default ProjectGlossary;
