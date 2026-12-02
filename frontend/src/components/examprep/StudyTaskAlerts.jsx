import React from 'react';
import { Bell, X } from 'lucide-react';

export default function StudyTaskAlerts({ alerts, dismissAlert }) {
  return (
    <>
      <div role="alert" className="sr-only">
        {alerts.map(task => 'Time’s up for ' + task.title + '.').join(' ')}
      </div>
      {alerts.length > 0 && (
        <section aria-label="Study task reminders" className="fixed bottom-3 right-3 z-40 flex max-h-[45dvh] w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2 overflow-y-auto rounded-xl sm:bottom-4 sm:right-4">
          {alerts.map(task => (
            <div key={task.id} className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-amber-950 shadow-md">
              <Bell aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-amber-800" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Time’s up</p>
                <p className="break-words text-sm">{task.title}</p>
              </div>
              <button type="button" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-amber-100 focus-visible:outline focus-visible:outline-2"
                aria-label={'Dismiss reminder for ' + task.title} onClick={() => dismissAlert(task.id)}><X className="h-4 w-4" /></button>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
