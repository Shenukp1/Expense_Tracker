import { useEffect, useState } from 'react';

interface BudgetEntry {
  id: number;
  category: string;
  amount: number;
}

export default function App() {
  const [records, setRecords] = useState<BudgetEntry[]>([]);

  useEffect(() => {
    // In development, target the local C# backend. 
    // In production, this would be your Cloudflare public URL.
    fetch('http://localhost:8080/api/budget')
      .then(res => res.json())
      .then(data => setRecords(data))
      .catch(err => console.error('Failed to fetch budget records:', err));
  }, []);

  return (
    <div className="container">
      <h1>Budget Tracker live Data</h1>
      <ul>
        {records.map(entry => (
          <li key={entry.id}>{entry.category}: ${entry.amount.toFixed(2)}</li>
        ))}
      </ul>
    </div>
  );
}
