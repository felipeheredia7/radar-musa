/**
 * Logo do Radar Musa, da mesma família do MSA Turbo (gerada a partir dela; original em D:\Claude\MSA\assets).
 * O monograma oficial da MSA continua sendo o arquivo autorizado pela equipe.
 */
export function Brand() {
  return (
    <div className="brand">
      <img className="brand__logo" src={`${import.meta.env.BASE_URL}brand/logo-radar-musa.png`}
        srcSet={`${import.meta.env.BASE_URL}brand/logo-radar-musa-220.png 220w, ${import.meta.env.BASE_URL}brand/logo-radar-musa.png 320w`}
        sizes="(max-width: 767px) 96px, 146px" alt="Radar Musa · MSA" width={320} height={127} />
    </div>
  )
}
