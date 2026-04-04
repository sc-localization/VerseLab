import React, { useState } from 'react';
import {
  Typography,
  Card,
  Button,
  Upload,
  Progress,
  Tag,
  Space,
  Modal,
  Checkbox,
  App,
  theme,
} from 'antd';
import { CloudUploadOutlined, DownloadOutlined } from '@ant-design/icons';
import { observer } from 'mobx-react-lite';
import { authStore } from '../../store/authStore';
import { projectRoleStore } from '../../store/projectRoleStore';
import { projectSettingsStore } from '../../store/projectSettingsStore';

interface Props {
  projectId: string;
}

const ImportExportTab: React.FC<Props> = observer(({ projectId }) => {
  const { notification } = App.useApp();
  const { token: themeToken } = theme.useToken();
  const [replaceOnImport, setReplaceOnImport] = useState(false);

  const { importPreview, uploading } = projectSettingsStore;

  const handleFilePreview = async (file: File) => {
    try {
      await projectSettingsStore.importPreviewFile(projectId, file);
    } catch (err) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      const detail = errObj.response?.data?.detail;

      notification.error({ message: detail ?? 'Failed to preview file' });
    }

    return false;
  };

  const handleConfirmImport = async () => {
    try {
      const count = await projectSettingsStore.confirmImport(
        projectId,
        replaceOnImport
      );

      notification.success({
        message: `Import successful! ${String(count)} tasks imported.`,
      });
    } catch (err) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      const detail = errObj.response?.data?.detail;

      notification.error({ message: detail ?? 'Import failed' });
    }
  };

  const handleExport = async (format: 'json' | 'ini') => {
    try {
      await projectSettingsStore.exportData(projectId, format);
    } catch {
      notification.error({ message: 'Export failed' });
    }
  };

  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      <Card title="Import Data" style={{ flex: 1, minWidth: 300 }}>
        <Typography.Text
          type="secondary"
          style={{ display: 'block', marginBottom: 16 }}
        >
          Upload INI files for Translation or JSON for NER.
        </Typography.Text>

        {projectRoleStore.isManager && !authStore.isAdmin && (
          <Typography.Text
            type="warning"
            style={{
              display: 'block',
              marginBottom: 16,
              fontSize: 13,
            }}
          >
            Note: As a Manager, your imports will require admin approval before
            being applied.
          </Typography.Text>
        )}

        <Checkbox
          checked={replaceOnImport}
          onChange={(e) => setReplaceOnImport(e.target.checked)}
          style={{ marginBottom: 12 }}
        >
          Replace existing tasks
        </Checkbox>

        <Upload.Dragger
          beforeUpload={handleFilePreview}
          showUploadList={false}
          disabled={uploading}
        >
          <p className="ant-upload-drag-icon">
            <CloudUploadOutlined />
          </p>
          <p className="ant-upload-text">Click or drag file to upload</p>
        </Upload.Dragger>

        {uploading && (
          <Progress percent={50} status="active" style={{ marginTop: 16 }} />
        )}

        {/* Import preview */}
        <Modal
          title="Import Preview"
          open={!!importPreview}
          onCancel={() => projectSettingsStore.clearImportPreview()}
          onOk={() => void handleConfirmImport()}
          okText={`Import ${String(importPreview?.total_tasks ?? 0)} tasks`}
          confirmLoading={uploading}
        >
          {importPreview && (
            <div>
              <Typography.Text
                type="secondary"
                style={{ display: 'block', marginBottom: 8 }}
              >
                File: {importPreview.filename}
              </Typography.Text>

              <Space
                orientation="vertical"
                style={{ width: '100%', marginBottom: 16 }}
              >
                <Typography.Text>
                  <strong>{importPreview.total_tasks}</strong> tasks found
                </Typography.Text>

                {importPreview.with_entities > 0 && (
                  <Typography.Text>
                    {importPreview.with_entities} tasks with entities (
                    {importPreview.entities_count} total)
                  </Typography.Text>
                )}
              </Space>

              <Typography.Text
                type="secondary"
                style={{
                  display: 'block',
                  marginBottom: 4,
                  fontSize: 12,
                }}
              >
                Sample (first {Math.min(10, importPreview.sample.length)}):
              </Typography.Text>

              <div style={{ maxHeight: 200, overflow: 'auto' }}>
                {importPreview.sample.map((s, i) => (
                  <div
                    key={i}
                    style={{
                      padding: '4px 0',
                      borderBottom: `1px solid ${themeToken.colorBorderSecondary}`,
                      fontSize: 12,
                    }}
                  >
                    {s.id && (
                      <Tag
                        style={{
                          fontSize: 10,
                          padding: '0 4px',
                          margin: '0 4px 0 0',
                        }}
                      >
                        {s.id}
                      </Tag>
                    )}
                    {s.key && (
                      <Tag
                        style={{
                          fontSize: 10,
                          padding: '0 4px',
                          margin: '0 4px 0 0',
                        }}
                      >
                        {s.key}
                      </Tag>
                    )}

                    <Typography.Text ellipsis style={{ fontSize: 12 }}>
                      {s.text}
                    </Typography.Text>

                    {(s.entities_count ?? 0) > 0 && (
                      <Tag color="blue" style={{ fontSize: 10, marginLeft: 4 }}>
                        {s.entities_count} entities
                      </Tag>
                    )}
                  </div>
                ))}
              </div>

              <Checkbox
                checked={replaceOnImport}
                onChange={(e) => setReplaceOnImport(e.target.checked)}
                style={{ marginTop: 12 }}
              >
                Replace existing tasks
              </Checkbox>
            </div>
          )}
        </Modal>
      </Card>

      <Card title="Export Data" style={{ flex: 1, minWidth: 300 }}>
        <Typography.Text
          type="secondary"
          style={{ display: 'block', marginBottom: 16 }}
        >
          Download approved annotations for VerseBridge training.
        </Typography.Text>

        <Space>
          <Button
            icon={<DownloadOutlined />}
            onClick={() => void handleExport('json')}
          >
            JSON (NER)
          </Button>

          <Button
            icon={<DownloadOutlined />}
            onClick={() => void handleExport('ini')}
          >
            INI (Trans)
          </Button>
        </Space>
      </Card>
    </div>
  );
});

export default ImportExportTab;
