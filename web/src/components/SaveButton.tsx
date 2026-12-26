import Icon from './Icon'

export default function SaveButton({ title, saved, onSave }: { title: string; saved: boolean; onSave: () => void }) {
  return <button className="keep" onClick={onSave} aria-pressed={saved} aria-label={`${saved ? 'Remove' : 'Save'} ${title}`} title={saved ? 'Saved' : 'Save'}><Icon name="save" filled={saved} /></button>
}
