import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <p className="text-6xl font-extrabold text-rule">404</p>
      <p className="mt-2 font-semibold">This page does not exist</p>
      <Link to="/" className="mt-4 inline-block font-semibold text-line-blue hover:underline">Go home</Link>
    </div>
  );
}
