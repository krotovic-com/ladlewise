import Link from "next/link";

/** "Návrhy AI | Moje kuchařka" switch at the top of the recipes tab. */
export function RecipesNav({
  active,
  label,
  ideas,
  cookbook,
}: {
  active: "ideas" | "cookbook";
  label: string;
  ideas: string;
  cookbook: string;
}) {
  const item = (href: string, text: string, current: boolean) => (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`text-small flex flex-1 justify-center rounded-full py-2 font-semibold ${
        current ? "text-ink bg-white" : "text-ink-muted"
      }`}
    >
      {text}
    </Link>
  );
  return (
    <nav aria-label={label} className="px-5 md:px-7 xl:px-10">
      <div className="bg-cream flex gap-1 rounded-full p-1 md:w-[320px]">
        {item("/recipes", ideas, active === "ideas")}
        {item("/recipes/cookbook", cookbook, active === "cookbook")}
      </div>
    </nav>
  );
}
