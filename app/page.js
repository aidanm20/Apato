import Link from 'next/link';

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16 text-center">
      <p className="uppercase tracking-wide text-sm text-gray-500 mb-4">
        This is not another apartment-search website.
      </p>
      <h1 className="text-4xl md:text-5xl font-bold max-w-2xl mb-4">
        Already found a few properties?
      </h1>
      <p className="text-2xl md:text-3xl text-gray-700 max-w-2xl mb-6">
        Let&rsquo;s see which one truly fits your life.
      </p>
      <p className="text-gray-600 max-w-xl mb-10">
        Import the two or three properties you&rsquo;ve already found from Zillow,
        StreetEasy, a broker, or anywhere else. We&rsquo;ll help you compare estimated
        costs, move-in cash, commute, everyday convenience, and the questions still
        worth asking before you sign.
      </p>

      <div className="flex flex-col sm:flex-row gap-4">
        <Link
          href="/compare/new"
          className="bg-black text-white px-6 py-3 rounded-lg font-medium hover:bg-gray-800"
        >
          Start Comparing My Properties
        </Link>
        <Link
          href="/compare/sample"
          className="border border-gray-300 px-6 py-3 rounded-lg font-medium hover:bg-gray-50"
        >
          View a Sample Comparison
        </Link>
      </div>
    </main>
  );
}
