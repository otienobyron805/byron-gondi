import { doc, setDoc, getDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { db as firestore } from '../db/firebase';

export interface KJSEAClassification {
  code: string;
  performance: string;
  category: string;
}

export interface LearnerClassificationRecord extends KJSEAClassification {
  admissionNumber: string;
  learnerName?: string;
  totalPoints: number;
  updatedAt?: string;
}

// ==============================================
// KJSEA TOTAL POINT CLASSIFICATION
// ==============================================
export function getKJSEAClassification(totalPoints: number): KJSEAClassification {
  if (totalPoints >= 68) return {
    code: 'EE1',
    performance: 'Exceeding Expectations 1',
    category: 'C1 — National'
  };
  if (totalPoints >= 60) return {
    code: 'EE2',
    performance: 'Exceeding Expectations 2',
    category: 'C1 — National'
  };
  if (totalPoints >= 52) return {
    code: 'ME1',
    performance: 'Meeting Expectations 1',
    category: 'C2 — Extra-County'
  };
  if (totalPoints >= 43) return {
    code: 'ME2',
    performance: 'Meeting Expectations 2',
    category: 'C2 — Extra-County'
  };
  if (totalPoints >= 34) return {
    code: 'AE1',
    performance: 'Approaching Expectations 1',
    category: 'C3 — County'
  };
  if (totalPoints >= 25) return {
    code: 'AE2',
    performance: 'Approaching Expectations 2',
    category: 'C3 — County'
  };
  if (totalPoints >= 16) return {
    code: 'BE1',
    performance: 'Below Expectations 1',
    category: 'C4 — Sub-County'
  };
  if (totalPoints >= 9) return {
    code: 'BE2',
    performance: 'Below Expectations 2',
    category: 'C4 — Sub-County'
  };
  return {
    code: 'BE2',
    performance: 'Below Expectations 2',
    category: 'C4 — Sub-County'
  };
}

// ==============================================
// SAVE CLASSIFICATION TO FIREBASE
// ==============================================
export async function saveClassification(
  admissionNumber: string,
  totalPoints: number,
  learnerName?: string
): Promise<LearnerClassificationRecord | null> {
  const classification = getKJSEAClassification(totalPoints);
  const docData: LearnerClassificationRecord = {
    admissionNumber,
    learnerName,
    totalPoints,
    ...classification,
    updatedAt: new Date().toISOString()
  };

  try {
    const docRef = doc(firestore, 'learner_classification', admissionNumber);
    await setDoc(docRef, docData, { merge: true });
    console.log('✅ Classification Saved to Firebase:', docData.code, docData.category);
    return docData;
  } catch (err) {
    console.error("Error saving classification to Firebase:", err);
  }
  return docData;
}

// ==============================================
// READ CLASSIFICATION FROM FIREBASE
// ==============================================
export async function getClassification(admissionNumber: string): Promise<LearnerClassificationRecord | null> {
  try {
    const docRef = doc(firestore, 'learner_classification', admissionNumber);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data() as LearnerClassificationRecord;
    }
  } catch (err) {
    console.error("Error reading classification from Firebase:", err);
  }
  return null;
}

export async function getAllClassifications(): Promise<LearnerClassificationRecord[]> {
  try {
    const q = query(collection(firestore, 'learner_classification'));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => doc.data() as LearnerClassificationRecord);
  } catch (err) {
    console.error("Error reading all classifications from Firebase:", err);
  }
  return [];
}
