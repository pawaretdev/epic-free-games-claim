import GameCard from "@/entrypoints/components/GameCard.tsx";
import {useStorageValue} from "@/entrypoints/hooks/useStorage.ts";
import {CLAIM_HISTORY_KEY, ClaimedGame, claimedGameKey} from "@/entrypoints/utils/claimHistory.ts";
import {readCounter} from "@/entrypoints/utils/helpers.ts";
import {claimedMetaLine} from "@/entrypoints/utils/popupText.ts";
import {t} from "@/entrypoints/utils/i18n.ts";

// Every game the extension claimed, newest first (see claimHistory.ts).
function ClaimedList() {
    const history = useStorageValue<ClaimedGame[]>(CLAIM_HISTORY_KEY) ?? [];
    // The header counts claims made before this list existed too.
    const hasUnlisted = readCounter(useStorageValue<unknown>("counter")) > history.length;

    return (
        <div className="tab-content">
            {history.length === 0 && <p className="empty-state">{t("claimedEmpty")}</p>}
            {history.length > 0 && (
                <div className="game-list">
                    {history.map((game) => <GameCard game={game} meta={claimedMetaLine(game)} key={claimedGameKey(game)}/>)}
                </div>
            )}
            {hasUnlisted && <p className="hint">{t("claimedUnlistedHint")}</p>}
        </div>
    );
}

export default ClaimedList;
