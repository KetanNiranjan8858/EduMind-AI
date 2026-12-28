import React from 'react';
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';

export default function SidebarToggle({ expanded, onToggle, controls, label, right = false }) {
  const Open = right ? PanelRightOpen : PanelLeftOpen;
  const Close = right ? PanelRightClose : PanelLeftClose;
  const Icon = expanded ? Close : Open;
  const action = (expanded ? 'Collapse ' : 'Expand ') + label;
  return (
    <button type="button" className="sidebar-toggle" aria-label={action} title={action}
      aria-controls={controls} aria-expanded={expanded} onClick={onToggle}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
