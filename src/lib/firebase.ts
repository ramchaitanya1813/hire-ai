import {initializeApp} from 'firebase/app';
import {getAuth} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyCExaJyQinhH2-fwQEaA2nszW0JcqdI0xo',
  authDomain: 'hireai-74d73.firebaseapp.com',
  projectId: 'hireai-74d73',
  storageBucket: 'hireai-74d73.firebasestorage.app',
  messagingSenderId: '83223261270',
  appId: '1:83223261270:web:d79247ed4a190cc3628bf7',
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
