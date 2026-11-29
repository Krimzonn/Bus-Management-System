import Icon from "./Icon.jsx";

// Logo mark + name block. It renders only the inner content (mark and text);
// the caller supplies the wrapper (a link on the landing page, a div in the
// auth layout). `prefix` sets the class names (`${prefix}-brand-mark`, ...) so
// each stylesheet styles its own copy and no global rule is shared or changed.
export default function BrandLogo({
  prefix,
  name = "Al-Madani Travellers",
  descriptor = "Bus Management System",
}) {
  return (
    <>
      <span className={`${prefix}-brand-mark`}>
        <Icon name="bus" size={20} />
      </span>
      <span className={`${prefix}-brand-text`}>
        <span className={`${prefix}-brand-name`}>{name}</span>
        {descriptor && (
          <span className={`${prefix}-brand-sub`}>{descriptor}</span>
        )}
      </span>
    </>
  );
}
