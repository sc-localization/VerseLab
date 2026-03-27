import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag } from 'antd';
import type { NERAnnotationResult } from '../../types/api';
import { LABEL_COLORS } from '../../types';

interface Props {
  result: NERAnnotationResult;
}

const NEREntityTags: React.FC<Props> = observer(({ result }) => {
  const entities = result;
  if (!Array.isArray(entities) || entities.length === 0) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        No entities
      </Typography.Text>
    );
  }

  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {entities.map((e, i) => (
        <Tag
          key={i}
          color={LABEL_COLORS[e.label]}
          style={{ fontSize: 11, margin: 0 }}
        >
          {e.text} <sub style={{ fontSize: 9 }}>{e.label}</sub>
        </Tag>
      ))}
    </div>
  );
});

export default NEREntityTags;
