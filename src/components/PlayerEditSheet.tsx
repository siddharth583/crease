import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { addNamedPlayer, changePlayer, nameTakenBy, playerName } from '../engine/engine.ts';
import { suggestNames } from '../engine/names.ts';
import { photoKey } from '../engine/photos.ts';
import type { Match } from '../engine/types.ts';
import { newId } from '../store/matches.tsx';
import { useSquad } from '../store/squad.ts';
import { colors, font, radius, space } from '../theme.ts';
import { useKnownNames } from './NameSuggestions.tsx';
import { Button, Chip, Segmented, Sheet } from './ui.tsx';

/** One person, two names: any case or spacing, and a renamed player's old name is them too. */
const samePerson = (a: string, b: string) => photoKey(a) === photoKey(b);

/**
 * Pick a player for a slot in this match: the squad first (picked for this match or not), players from past matches
 * once two letters are typed, or a new name. Nobody already in either side is offered; typing one says where they
 * play. `playerId` is who the slot is now ('' for a new slot); `current` their name.
 */
function PlayerPicker({
  match,
  playerId,
  current,
  hint,
  label,
  error,
  onType,
  onPick,
}: {
  match: Match;
  playerId: string;
  current?: string;
  hint: string;
  label: string;
  error: string | null;
  onType: () => void;
  onPick: (name: string) => void;
}) {
  const [query, setQuery] = useState('');
  const { squad } = useSquad();
  const known = useKnownNames();

  const isThem = (name: string) => Boolean(current && samePerson(name, current));
  const free = (name: string) => !isThem(name) && !nameTakenBy(match, playerId, name, samePerson);
  // Everyone else in the match: never offered.
  const taken = match.teams.flatMap((t) => t.players.filter((p) => p.id !== playerId).map((p) => p.name));
  const q = query.trim().toLowerCase();
  // The squad first, picked for this match or not.
  const fromSquad = squad
    .map((p) => p.name.trim())
    .filter((n) => n && free(n) && (!q || n.toLowerCase().startsWith(q) || n.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))))
    .sort((a, b) => a.localeCompare(b));
  // Typing finds players from past matches too, after the squad's.
  const others = q.length >= 2 ? suggestNames(query, known, [...taken, ...fromSquad, ...(current ? [current] : [])], 6).filter(free) : [];
  const choices = [...fromSquad, ...others];

  const typed = query.trim().replace(/\s+/g, ' ');
  const typedTaken = typed ? nameTakenBy(match, playerId, typed, samePerson) : null;
  const typedIsThem = typed !== '' && isThem(typed);
  const exact = choices.find((n) => samePerson(n, typed));

  return (
    <>
      <Text style={styles.hint}>{hint}</Text>
      <TextInput
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          onType();
        }}
        returnKeyType="search"
        autoCapitalize="words"
        autoCorrect={false}
        maxLength={28}
        style={styles.input}
        placeholder="Search the squad or type a name"
        placeholderTextColor={colors.faint}
        accessibilityLabel={label}
      />
      <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
        {choices.map((name) => (
          <Chip key={name} icon="person-outline" label={name} onPress={() => onPick(name)} />
        ))}
        {!choices.length && !typed && <Text style={styles.hint}>Everyone in the squad is already playing.</Text>}
      </ScrollView>
      {typedTaken ? (
        <Text style={styles.error} accessibilityRole="alert">
          {typedTaken.player.name} is already playing for {typedTaken.team.name}.
        </Text>
      ) : typedIsThem ? (
        <Text style={styles.hint}>That’s who is there now. Use Rename to fix a spelling.</Text>
      ) : null}
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}.
        </Text>
      )}
      {typed !== '' && !typedTaken && !typedIsThem && (
        <Button label={`Use ${exact ?? typed}`} icon="person-add-outline" variant={exact ? 'primary' : 'ghost'} onPress={() => onPick(exact ?? typed)} />
      )}
    </>
  );
}

type Mode = 'rename' | 'replace';

/**
 * Change one player in a match's XI: fix their name, or put someone else in their place (a squad player, picked for
 * this match or not, or a new name). Either way their id stays, so every ball, wicket and over goes with the new name,
 * and so do the stats and the photo. Nobody already in either side can be picked.
 */
export function PlayerEditSheet({
  match,
  playerId,
  onClose,
  onSave,
}: {
  match: Match;
  playerId: string;
  onClose: () => void;
  /** The changed match, and a line to say what changed. */
  onSave: (next: Match, message: string) => void;
}) {
  const current = playerName(match, playerId);
  const [mode, setMode] = useState<Mode>('rename');
  const [draft, setDraft] = useState(current);
  const [error, setError] = useState<string | null>(null);

  const apply = (name: string, replace: boolean) => {
    const next = changePlayer(match, playerId, name, { replace, same: samePerson });
    if (typeof next === 'string') return setError(next);
    if (!next || next === match) return onClose();
    const now = playerName(next, playerId);
    onSave(next, replace ? `${now} replaces ${current}` : `${current} is now ${now}`);
  };

  const renameReady = draft.trim() !== '' && draft.trim().replace(/\s+/g, ' ') !== current;

  return (
    <Sheet visible onClose={onClose} title={current}>
      <View style={{ gap: space.md }}>
        <Segmented
          value={mode}
          onChange={(m) => {
            setMode(m);
            setError(null);
          }}
          options={[
            { value: 'rename', label: 'Rename' },
            { value: 'replace', label: 'Replace' },
          ]}
        />
        {mode === 'rename' ? (
          <>
            <Text style={styles.hint}>Fix the spelling. Every ball stays theirs.</Text>
            <TextInput
              value={draft}
              onChangeText={(t) => {
                setDraft(t);
                setError(null);
              }}
              onSubmitEditing={() => renameReady && apply(draft, false)}
              returnKeyType="done"
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={28}
              style={styles.input}
              placeholder="Name"
              placeholderTextColor={colors.faint}
              accessibilityLabel={`New name for ${current}`}
            />
            {error && (
              <Text style={styles.error} accessibilityRole="alert">
                {error}.
              </Text>
            )}
            <Button label="Save name" icon="checkmark" disabled={!renameReady} onPress={() => apply(draft, false)} />
          </>
        ) : (
          <PlayerPicker
            match={match}
            playerId={playerId}
            current={current}
            hint="Someone else played. They take over this slot: every ball, wicket and over."
            label={`Who played instead of ${current}`}
            error={error}
            onType={() => setError(null)}
            onPick={(name) => apply(name, true)}
          />
        )}
      </View>
    </Sheet>
  );
}

/**
 * Add someone left out of a side's XI, after the match or while fixing it: then they can be given overs, catches or
 * an innings in the over editor. Same choices as replacing a player.
 */
export function AddPlayerSheet({
  match,
  teamId,
  onClose,
  onSave,
}: {
  match: Match;
  teamId: string;
  onClose: () => void;
  /** The match with them added, and a line to say so. */
  onSave: (next: Match, message: string) => void;
}) {
  const team = match.teams.find((t) => t.id === teamId);
  const [id] = useState(newId);
  const [error, setError] = useState<string | null>(null);
  if (!team) return null;
  return (
    <Sheet visible onClose={onClose} title={`Add to ${team.name}`}>
      <View style={{ gap: space.md }}>
        <PlayerPicker
          match={match}
          playerId={id}
          hint="Someone who played but isn’t in the XI. Then give them their overs or innings in the over editor."
          label={`Who to add to ${team.name}`}
          error={error}
          onType={() => setError(null)}
          onPick={(name) => {
            const next = addNamedPlayer(match, teamId, name, id, samePerson);
            if (typeof next === 'string') return setError(next);
            if (!next) return onClose();
            onSave(next, `${playerName(next, id)} added to ${team.name}`);
          }}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19, ...font.regular },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19, ...font.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  input: {
    color: colors.text,
    fontSize: 15,
    ...font.semibold,
    backgroundColor: colors.inset,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    height: 44,
  },
});
