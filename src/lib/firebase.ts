import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

export enum HaremRank {
  QUEEN = '皇后',
  IMPERIAL_NOBLE_CONSORT = '皇貴妃',
  NOBLE_CONSORT = '貴妃',
  CONSORT = '妃',
  CONCUBINE = '嬪',
  NOBLE_LADY = '貴人',
  FIRST_ATTENDANT = '常在',
  SECOND_ATTENDANT = '答應',
  PALACE_MAID = '官女子',
  DOWAGER = '皇太后',
  COLD_PALACE = '冷宮'
}

export interface Idol {
  id: string;
  name: string;
  group: string;
  rank: HaremRank;
  userId: string;
  createdAt: any;
  lastFavoredAt?: any;
  status?: string;
  imageUrl?: string;
  birthday?: string;
  firstFollowedAt?: string;
  favorPoints?: number;
}

export interface InteractionLog {
  id: string;
  idolId: string;
  userId: string;
  action: string;
  note: string;
  timestamp: any;
}
