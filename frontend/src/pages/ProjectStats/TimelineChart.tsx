import React from 'react';
import { observer } from 'mobx-react-lite';
import { Typography, Card, theme } from 'antd';

interface TimelineEntry {
  date: string;
  total: number;
  approved: number;
  rejected: number;
}

interface Props {
  timeline: TimelineEntry[];
}

const TimelineChart: React.FC<Props> = observer(({ timeline }) => {
  const { token: themeToken } = theme.useToken();
  const timelineMax = Math.max(...timeline.map((t) => t.total), 1);

  return (
    <Card title="Activity (Last 30 Days)" style={{ marginBottom: 24 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: 2,
          height: 120,
        }}
      >
        {timeline.map((entry) => (
          <div
            key={entry.date}
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 0,
              minWidth: 0,
            }}
            title={`${entry.date}: ${String(entry.total)} total, ${String(entry.approved)} approved`}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                height: 100,
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: `${String((entry.approved / timelineMax) * 100)}%`,
                  background: themeToken.colorSuccess,
                  borderRadius: '2px 2px 0 0',
                  minHeight: entry.approved > 0 ? 2 : 0,
                }}
              />

              <div
                style={{
                  width: '100%',
                  height: `${String(((entry.total - entry.approved) / timelineMax) * 100)}%`,
                  background: themeToken.colorBorderSecondary,
                  minHeight: entry.total - entry.approved > 0 ? 2 : 0,
                }}
              />
            </div>

            <Typography.Text
              type="secondary"
              style={{ fontSize: 8, lineHeight: 1, marginTop: 2 }}
            >
              {entry.date.slice(5)}
            </Typography.Text>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 8, display: 'flex', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 2,
              background: themeToken.colorSuccess,
            }}
          />

          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            Approved
          </Typography.Text>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 2,
              background: themeToken.colorBorderSecondary,
            }}
          />

          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
            Other
          </Typography.Text>
        </div>
      </div>
    </Card>
  );
});

export default TimelineChart;
