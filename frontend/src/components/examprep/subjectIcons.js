import {
  Layers,
  Sigma,
  Cpu,
  Server,
  Code,
  GitBranch,
  Network,
  FileCode,
  HardDrive,
  Database,
  Wifi,
  Languages,
  Brain,
  Globe,
  BookOpen
} from 'lucide-react';

/**
 * Maps a subject ID to its corresponding Lucide icon component.
 */
export function getSubjectIcon(id) {
  switch (id) {
    case 'all':
      return Layers;
    case 'cgl_english':
    case 'ssc_english':
      return Languages;
    case 'cgl_reasoning':
    case 'ssc_reasoning':
      return Brain;
    case 'cgl_awareness':
    case 'ssc_awareness':
      return Globe;
    case 'cgl_quant':
    case 'ssc_quant':
    case 'aptitude':
    case 'math':
      return Sigma;
    case 'dl':
      return Cpu;
    case 'coa':
      return Server;
    case 'ds':
      return Code;
    case 'algo':
      return GitBranch;
    case 'toc':
      return Network;
    case 'cd':
      return FileCode;
    case 'os':
      return HardDrive;
    case 'dbms':
      return Database;
    case 'cn':
      return Wifi;
    default:
      return BookOpen;
  }
}
