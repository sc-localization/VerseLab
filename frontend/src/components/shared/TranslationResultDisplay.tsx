import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Tag } from 'antd';
import type { TranslationAnnotationResult } from '../../types/api';

interface Props {
  result: TranslationAnnotationResult;
}

const TranslationResultDisplay: React.FC<Props> = observer(({ result }) => {
  return (
    <div>
      {Object.entries(result).map(([lang, text]) => (
        <div key={lang} style={{ marginBottom: 2 }}>
          <Tag style={{ fontSize: 10, padding: '0 4px', margin: '0 4px 0 0' }}>
            {lang}
          </Tag>

          <Typography.Text style={{ fontSize: 12 }}>{text}</Typography.Text>
        </div>
      ))}
    </div>
  );
});

export default TranslationResultDisplay;
