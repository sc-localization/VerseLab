import React from 'react';
import { observer } from 'mobx-react-lite';
import { Modal, Form, Input, Select } from 'antd';
import type { UseMutationResult } from '@tanstack/react-query';
import type { ProjectType } from '../../types/api';
import { ProjectTypes } from '../../types';
import { LANGUAGE_OPTIONS } from '../../constants/languages';

interface CreateValues {
  name: string;
  type: ProjectType;
  source_language?: string;
  target_languages?: string[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  createProject: UseMutationResult<unknown, unknown, CreateValues>;
}

const NewProjectModal: React.FC<Props> = observer(
  ({ open, onClose, createProject }) => {
    const [form] = Form.useForm();

    return (
      <Modal
        title="New Project"
        open={open}
        onCancel={() => {
          onClose();
          form.resetFields();
        }}
        onOk={() => form.submit()}
        confirmLoading={createProject.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values: CreateValues) => {
            createProject.mutate(values, {
              onSuccess: () => {
                onClose();
                form.resetFields();
              },
            });
          }}
          initialValues={{ type: 'TRANSLATION' }}
        >
          <Form.Item
            name="name"
            label="Project Name"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>

          <Form.Item name="type" label="Type" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'TRANSLATION', label: 'Translation' },
                {
                  value: 'NER',
                  label: 'Named Entity Recognition (NER)',
                },
              ]}
            />
          </Form.Item>

          <Form.Item
            noStyle
            shouldUpdate={(prev: { type: string }, cur: { type: string }) =>
              prev.type !== cur.type
            }
          >
            {({ getFieldValue }) =>
              getFieldValue('type') === ProjectTypes.TRANSLATION && (
                <>
                  <Form.Item
                    name="source_language"
                    label="Source Language"
                    initialValue="en"
                  >
                    <Select showSearch options={LANGUAGE_OPTIONS} />
                  </Form.Item>
                  <Form.Item
                    name="target_languages"
                    label="Target Languages"
                    rules={[
                      {
                        required: true,
                        message: 'Select at least one target language',
                      },
                    ]}
                  >
                    <Select
                      mode="multiple"
                      showSearch
                      placeholder="Select target languages"
                      options={LANGUAGE_OPTIONS}
                    />
                  </Form.Item>
                </>
              )
            }
          </Form.Item>
        </Form>
      </Modal>
    );
  }
);

export default NewProjectModal;
