import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Card, Tag, theme } from 'antd';
import { LABEL_COLORS } from '../../types';

interface LabelEntry {
  label: string;
  count: number;
}

interface Props {
  labelStats: LabelEntry[];
}

const LabelDistribution: React.FC<Props> = observer(({ labelStats }) => {
  const { token: themeToken } = theme.useToken();
  const maxCount = labelStats[0]?.count ?? 1;

  return (
    <Card title="Entity Label Distribution">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {labelStats.map((entry) => (
          <div
            key={entry.label}
            style={{ display: 'flex', alignItems: 'center', gap: 8 }}
          >
            <Tag
              color={LABEL_COLORS[entry.label]}
              style={{ width: 80, textAlign: 'center', margin: 0 }}
            >
              {entry.label}
            </Tag>

            <div
              style={{
                flex: 1,
                height: 20,
                background: themeToken.colorBgLayout,
                borderRadius: 4,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${String((entry.count / maxCount) * 100)}%`,
                  background:
                    LABEL_COLORS[entry.label] || themeToken.colorPrimary,
                  borderRadius: 4,
                  transition: 'width 0.3s',
                }}
              />
            </div>

            <Typography.Text
              style={{ fontSize: 12, width: 40, textAlign: 'right' }}
            >
              {entry.count}
            </Typography.Text>
          </div>
        ))}
      </div>
    </Card>
  );
});

export default LabelDistribution;
