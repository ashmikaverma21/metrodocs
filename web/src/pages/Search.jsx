// Search titles, tags and summaries. Managers only ever see their own department.
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, errorMessage } from '../api/client';
import { PageHeader, Spinner, ErrorBox, Empty } from '../components/ui';
import DocumentCard from '../components/DocumentCard';

export default function Search() {
  const [text, setText] = useState('');
  const [term, setTerm] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setTerm(text.trim()), 350); // wait until typing pauses
    return () => clearTimeout(t);
  }, [text]);

  const q = useQuery({
    queryKey: ['search', term],
    queryFn: () => api.get('/documents/search', { params: { q: term } }).then((r) => r.data.documents),
    enabled: term.length >= 2,
  });

  return (
    <>
      <PageHeader title="Search" subtitle="Find documents by title, tag or what their summary says." />
      <label htmlFor="search" className="sr-only">Search documents</label>
      <input
        id="search" type="search" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="brake inspection, TS07, invoice…"
        className="mb-6 w-full rounded-xl border border-rule px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-line-blue"
      />
      {term.length < 2 && <Empty title="Type at least two letters">Search words match titles, tags and English summaries.</Empty>}
      {q.isFetching && <Spinner label="Searching" />}
      {q.isError && <ErrorBox error={errorMessage(q.error)} />}
      {q.data && !q.isFetching && q.data.length === 0 && <Empty title={`No documents match "${term}"`}>Try a shorter word or a trainset id.</Empty>}
      <div className="grid gap-3">{q.data && q.data.map((d) => <DocumentCard key={d.id} doc={d} />)}</div>
    </>
  );
}
