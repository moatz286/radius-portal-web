import { setRequestLocale } from "next-intl/server";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { use } from "react";

export default function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Home");
  const other = locale === "ar" ? "en" : "ar";

  return (
    <main className="flex flex-1 flex-col items-start gap-4 p-8 ps-10">
      <h1 className="text-3xl font-semibold">{t("title")}</h1>
      <p className="text-zinc-600">{t("subtitle")}</p>
      <p>
        {t("balance")}: <bdi>10,000.00 SDG</bdi>
      </p>
      <Link href="/" locale={other} className="underline">
        {t("switch")}
      </Link>
    </main>
  );
}
